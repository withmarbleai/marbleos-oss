package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
)

type proxyServer struct {
	cfg        proxyConfig
	httpClient *http.Client
	logger     *log.Logger
}

func newProxyServer(cfg proxyConfig, logger *log.Logger, httpClient *http.Client) *proxyServer {
	return &proxyServer{
		cfg:        cfg,
		httpClient: httpClient,
		logger:     logger,
	}
}

func (server *proxyServer) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", server.handleHealthz)
	mux.HandleFunc("/v1/models", server.handleModels)
	mux.HandleFunc("/v1/responses", server.handleResponses)
	return mux
}

func (server *proxyServer) handleHealthz(writer http.ResponseWriter, _ *http.Request) {
	writeJSON(writer, http.StatusOK, map[string]any{"ok": true})
}

func (server *proxyServer) handleModels(writer http.ResponseWriter, _ *http.Request) {
	models := make([]map[string]any, 0, len(server.cfg.ModelCatalog))
	for _, model := range server.cfg.ModelCatalog {
		models = append(models, map[string]any{
			"id":       model,
			"object":   "model",
			"created":  0,
			"owned_by": "anthropic",
		})
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"object": "list",
		"data":   models,
	})
}

func (server *proxyServer) handleResponses(writer http.ResponseWriter, request *http.Request) {
	if request.Method != http.MethodPost {
		writeOpenAIError(writer, http.StatusMethodNotAllowed, "method_not_allowed", "Only POST is supported.")
		return
	}

	var openAIRequest openAIResponsesRequest
	if err := json.NewDecoder(request.Body).Decode(&openAIRequest); err != nil {
		writeOpenAIError(writer, http.StatusBadRequest, "invalid_request_error", fmt.Sprintf("Invalid JSON body: %v", err))
		return
	}

	anthropicRequest, toolRegistry, err := translateToAnthropic(openAIRequest, server.cfg)
	if err != nil {
		writeOpenAIError(writer, http.StatusBadRequest, "invalid_request_error", err.Error())
		return
	}

	apiKey := server.resolveAPIKey(request)
	if apiKey == "" {
		writeOpenAIError(writer, http.StatusBadRequest, "invalid_request_error", "Missing Anthropic API key.")
		return
	}

	bodyBytes, err := json.Marshal(anthropicRequest)
	if err != nil {
		writeOpenAIError(writer, http.StatusInternalServerError, "proxy_error", err.Error())
		return
	}

	if server.cfg.Verbose {
		server.logger.Printf("responses request model=%s stream=%t tools=%d", anthropicRequest.Model, anthropicRequest.Stream, len(anthropicRequest.Tools))
	}

	upstreamRequest, err := http.NewRequestWithContext(request.Context(), http.MethodPost, strings.TrimRight(server.cfg.UpstreamBaseURL, "/")+"/v1/messages", bytes.NewReader(bodyBytes))
	if err != nil {
		writeOpenAIError(writer, http.StatusInternalServerError, "proxy_error", err.Error())
		return
	}

	upstreamRequest.Header.Set("content-type", "application/json")
	upstreamRequest.Header.Set("anthropic-version", server.cfg.AnthropicVersion)
	upstreamRequest.Header.Set("x-api-key", apiKey)
	if anthropicRequest.Stream {
		upstreamRequest.Header.Set("accept", "text/event-stream")
	}

	upstreamResponse, err := server.httpClient.Do(upstreamRequest)
	if err != nil {
		writeOpenAIError(writer, http.StatusBadGateway, "upstream_error", err.Error())
		return
	}
	defer upstreamResponse.Body.Close()

	if upstreamResponse.StatusCode >= 400 {
		server.forwardUpstreamError(writer, upstreamResponse)
		return
	}

	if anthropicRequest.Stream {
		server.forwardStreamingResponse(writer, openAIRequest, toolRegistry, upstreamResponse)
		return
	}

	server.forwardJSONResponse(writer, openAIRequest, toolRegistry, upstreamResponse)
}

func (server *proxyServer) forwardJSONResponse(writer http.ResponseWriter, request openAIResponsesRequest, toolRegistry openAIToolRegistry, upstreamResponse *http.Response) {
	var message anthropicMessageData
	if err := json.NewDecoder(upstreamResponse.Body).Decode(&message); err != nil {
		writeOpenAIError(writer, http.StatusBadGateway, "upstream_error", fmt.Sprintf("Invalid Anthropic JSON response: %v", err))
		return
	}

	writeJSON(writer, http.StatusOK, translateAnthropicMessageToOpenAIResponse(request, toolRegistry, message))
}

func (server *proxyServer) forwardStreamingResponse(writer http.ResponseWriter, request openAIResponsesRequest, toolRegistry openAIToolRegistry, upstreamResponse *http.Response) {
	state := newOpenAIStreamState(request, toolRegistry)
	flusher, _ := writer.(http.Flusher)

	writer.Header().Set("content-type", "text/event-stream; charset=utf-8")
	writer.Header().Set("cache-control", "no-cache, no-transform")
	writer.Header().Set("connection", "keep-alive")
	writer.WriteHeader(http.StatusOK)

	eventWriter := func(payload map[string]any) error {
		if err := writeSSEEvent(writer, payload); err != nil {
			return err
		}
		if flusher != nil {
			flusher.Flush()
		}
		return nil
	}

	sendLifecycle := func(eventType string) error {
		return eventWriter(map[string]any{
			"type": eventType,
			"response": map[string]any{
				"id":                  state.ResponseID,
				"object":              "response",
				"created_at":          state.CreatedAt,
				"status":              "in_progress",
				"completed_at":        nil,
				"error":               nil,
				"incomplete_details":  nil,
				"model":               state.Model,
				"output":              []any{},
				"parallel_tool_calls": state.ParallelToolCalls,
				"store":               false,
				"tool_choice":         state.ToolChoice,
			},
			"sequence_number": state.nextSequence(),
		})
	}

	sentLifecycle := false
	err := streamAnthropicSSE(upstreamResponse, func(envelope anthropicResponseEnvelope) error {
		if !sentLifecycle && envelope.Type == "message_start" {
			if envelope.Message != nil {
				state.Model = fallbackString(envelope.Message.Model, state.Model)
				if envelope.Message.Usage != nil {
					state.Usage = *envelope.Message.Usage
				}
			}
			if err := sendLifecycle("response.created"); err != nil {
				return err
			}
			if err := sendLifecycle("response.in_progress"); err != nil {
				return err
			}
			sentLifecycle = true
			return nil
		}

		if !sentLifecycle {
			if err := sendLifecycle("response.created"); err != nil {
				return err
			}
			if err := sendLifecycle("response.in_progress"); err != nil {
				return err
			}
			sentLifecycle = true
		}

		switch envelope.Type {
		case "ping":
			return nil
		case "message_start":
			if envelope.Message != nil {
				state.Model = fallbackString(envelope.Message.Model, state.Model)
				if envelope.Message.Usage != nil {
					state.Usage = *envelope.Message.Usage
				}
			}
			return nil
		case "content_block_start":
			if envelope.ContentBlock == nil {
				return nil
			}
			switch envelope.ContentBlock.Type {
			case "text":
				return state.beginTextBlock(envelope.Index, eventWriter)
			case "tool_use":
				return state.beginToolCall(envelope.Index, providerToolCall{ID: envelope.ContentBlock.ID, Name: envelope.ContentBlock.Name, Input: envelope.ContentBlock.Input}, eventWriter)
			default:
				return state.finalizeCurrentTextGroup(eventWriter)
			}
		case "content_block_delta":
			if envelope.Delta == nil {
				return nil
			}
			switch envelope.Delta.Type {
			case "text_delta":
				part := state.TextBlocks[envelope.Index]
				if part == nil || state.CurrentTextGroup == nil {
					return nil
				}
				part.Text += envelope.Delta.Text
				return eventWriter(map[string]any{
					"type":            "response.output_text.delta",
					"item_id":         state.CurrentTextGroup.ItemID,
					"output_index":    state.CurrentTextGroup.OutputIndex,
					"content_index":   part.ContentIndex,
					"delta":           envelope.Delta.Text,
					"sequence_number": state.nextSequence(),
				})
			case "input_json_delta":
				if call := state.CustomToolCalls[envelope.Index]; call != nil {
					call.RawInputJSON += envelope.Delta.PartialJSON
					return nil
				}
				if call := state.MCPCalls[envelope.Index]; call != nil {
					call.Arguments += envelope.Delta.PartialJSON
					return eventWriter(map[string]any{
						"type":            "response.mcp_call_arguments.delta",
						"item_id":         call.ItemID,
						"output_index":    call.OutputIndex,
						"delta":           envelope.Delta.PartialJSON,
						"sequence_number": state.nextSequence(),
					})
				}
				call := state.FunctionCalls[envelope.Index]
				if call == nil {
					return nil
				}
				call.Arguments += envelope.Delta.PartialJSON
				return eventWriter(map[string]any{
					"type":            "response.function_call_arguments.delta",
					"item_id":         call.ItemID,
					"output_index":    call.OutputIndex,
					"delta":           envelope.Delta.PartialJSON,
					"sequence_number": state.nextSequence(),
				})
			default:
				return nil
			}
		case "content_block_stop":
			if part := state.TextBlocks[envelope.Index]; part != nil && state.CurrentTextGroup != nil {
				return state.finalizeCurrentTextPart(envelope.Index, eventWriter)
			}
			return state.finalizeToolCall(envelope.Index, eventWriter)
		case "message_delta":
			if envelope.Usage != nil {
				state.Usage = *envelope.Usage
			}
			return nil
		case "message_stop":
			if err := state.finalizeCurrentTextGroup(eventWriter); err != nil {
				return err
			}
			return eventWriter(map[string]any{
				"type":            "response.completed",
				"response":        state.buildResponseObject(),
				"sequence_number": state.nextSequence(),
			})
		case "error":
			message := "Anthropic stream error."
			if envelope.Error != nil && strings.TrimSpace(envelope.Error.Message) != "" {
				message = envelope.Error.Message
			}
			return eventWriter(map[string]any{
				"type": "error",
				"error": map[string]any{
					"message": message,
				},
				"sequence_number": state.nextSequence(),
			})
		default:
			return nil
		}
	})
	if err != nil {
		_ = eventWriter(map[string]any{
			"type": "error",
			"error": map[string]any{
				"message": fmt.Sprintf("Anthropic stream decode failed: %v", err),
			},
			"sequence_number": state.nextSequence(),
		})
	}

	_ = writeSSEDone(writer)
	if flusher != nil {
		flusher.Flush()
	}
}

func (server *proxyServer) forwardUpstreamError(writer http.ResponseWriter, upstreamResponse *http.Response) {
	body, _ := io.ReadAll(upstreamResponse.Body)
	message := strings.TrimSpace(string(body))
	if message == "" {
		message = upstreamResponse.Status
	}

	var parsed anthropicErrorPayload
	if err := json.Unmarshal(body, &parsed); err == nil && strings.TrimSpace(parsed.Message) != "" {
		message = parsed.Message
	}

	writeOpenAIError(writer, upstreamResponse.StatusCode, "upstream_error", message)
}

func (server *proxyServer) resolveAPIKey(request *http.Request) string {
	authorization := strings.TrimSpace(request.Header.Get("Authorization"))
	if strings.HasPrefix(strings.ToLower(authorization), "bearer ") {
		token := strings.TrimSpace(authorization[len("Bearer "):])
		if token != "" {
			return token
		}
	}

	return ""
}

func writeJSON(writer http.ResponseWriter, statusCode int, payload any) {
	writer.Header().Set("content-type", "application/json; charset=utf-8")
	writer.WriteHeader(statusCode)
	_ = json.NewEncoder(writer).Encode(payload)
}

func writeOpenAIError(writer http.ResponseWriter, statusCode int, code, message string) {
	writeJSON(writer, statusCode, openAIErrorResponse{
		Error: openAIErrorBody{
			Message: message,
			Type:    code,
			Code:    code,
		},
	})
}
