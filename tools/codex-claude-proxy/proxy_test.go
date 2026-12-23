package main

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTranslateToAnthropicWithToolLoop(t *testing.T) {
	request := openAIResponsesRequest{
		Model:        "claude-sonnet-4-20250514",
		Instructions: "Root instructions",
		Input: mustMarshal([]map[string]any{
			{
				"type": "message",
				"role": "developer",
				"content": []map[string]any{
					{"type": "input_text", "text": "Developer preamble"},
				},
			},
			{
				"type": "message",
				"role": "user",
				"content": []map[string]any{
					{"type": "input_text", "text": "Hello"},
				},
			},
			{
				"type":      "function_call",
				"name":      "update_plan",
				"call_id":   "call_123",
				"arguments": `{"plan":[{"step":"one","status":"completed"}]}`,
			},
			{
				"type":    "function_call_output",
				"call_id": "call_123",
				"output":  "done",
			},
		}),
		Tools: []json.RawMessage{
			mustMarshal(map[string]any{
				"type":        "function",
				"name":        "update_plan",
				"description": "Update the task plan",
				"parameters": map[string]any{
					"type": "object",
				},
			}),
		},
		ToolChoice:        "auto",
		ParallelToolCalls: boolPtr(false),
	}

	translated, _, err := translateToAnthropic(request, proxyConfig{
		DefaultModel:     defaultClaudeModel,
		DefaultMaxTokens: defaultMaxTokens,
	})
	if err != nil {
		t.Fatalf("translateToAnthropic: %v", err)
	}

	if translated.System != "Root instructions\n\nDeveloper preamble" {
		t.Fatalf("unexpected system prompt: %q", translated.System)
	}

	if len(translated.Messages) != 3 {
		t.Fatalf("expected 3 messages, got %d", len(translated.Messages))
	}

	if translated.Messages[1].Role != "assistant" || translated.Messages[1].Content[0]["type"] != "tool_use" {
		t.Fatalf("expected assistant tool_use message, got %#v", translated.Messages[1])
	}

	if translated.Messages[2].Role != "user" || translated.Messages[2].Content[0]["type"] != "tool_result" {
		t.Fatalf("expected user tool_result message, got %#v", translated.Messages[2])
	}

	if translated.ToolChoice["type"] != "auto" || translated.ToolChoice["disable_parallel_tool_use"] != true {
		t.Fatalf("unexpected tool choice: %#v", translated.ToolChoice)
	}
}

func TestTranslateToAnthropicWithMCPToolLoop(t *testing.T) {
	request := openAIResponsesRequest{
		Model: "claude-sonnet-4-20250514",
		Input: mustMarshal([]map[string]any{
			{
				"type": "message",
				"role": "user",
				"content": []map[string]any{
					{"type": "input_text", "text": "Find coffee"},
				},
			},
			{
				"type":         "mcp_call",
				"id":           "mcp_123",
				"name":         "google_maps_scraper",
				"server_label": "marble_curated_apps",
				"arguments":    `{"searchTerm":"coffee","location":"San Francisco"}`,
				"output":       `{"places":[{"name":"Blue Bottle"}]}`,
				"status":       "completed",
			},
		}),
		Tools: []json.RawMessage{
			mustMarshal(map[string]any{
				"type": "namespace",
				"name": "mcp__marble_curated_apps__",
				"tools": []map[string]any{
					{
						"type":        "function",
						"name":        "google_maps_scraper",
						"description": "Find places from Google Maps.",
						"parameters": map[string]any{
							"type": "object",
						},
					},
				},
			}),
		},
	}

	translated, registry, err := translateToAnthropic(request, proxyConfig{
		DefaultModel:     defaultClaudeModel,
		DefaultMaxTokens: defaultMaxTokens,
	})
	if err != nil {
		t.Fatalf("translateToAnthropic: %v", err)
	}

	if len(translated.Tools) != 1 {
		t.Fatalf("expected 1 translated tool, got %d", len(translated.Tools))
	}

	route := registry.ByMCPKey[mcpToolKey("marble_curated_apps", "google_maps_scraper")]
	if route.Kind != "function" || route.Namespace != "mcp__marble_curated_apps__" {
		t.Fatalf("expected namespaced function route, got %#v", route)
	}

	if translated.Messages[1].Role != "assistant" {
		t.Fatalf("expected assistant tool_use message, got %#v", translated.Messages[1])
	}
	if translated.Messages[1].Content[0]["name"] != route.ProviderName {
		t.Fatalf("expected translated tool name %q, got %#v", route.ProviderName, translated.Messages[1].Content[0]["name"])
	}
	if translated.Messages[2].Role != "user" || translated.Messages[2].Content[0]["type"] != "tool_result" {
		t.Fatalf("expected user tool_result message, got %#v", translated.Messages[2])
	}
}

func TestTranslateToAnthropicWithNamespacedFunctionCallLoop(t *testing.T) {
	request := openAIResponsesRequest{
		Model: "claude-sonnet-4-20250514",
		Input: mustMarshal([]map[string]any{
			{
				"type": "message",
				"role": "user",
				"content": []map[string]any{
					{"type": "input_text", "text": "Find coffee"},
				},
			},
			{
				"type":      "function_call",
				"name":      "google_maps_scraper",
				"namespace": "mcp__marble_curated_apps__",
				"call_id":   "call_123",
				"arguments": `{"searchTerm":"coffee","location":"San Francisco"}`,
			},
			{
				"type":    "function_call_output",
				"call_id": "call_123",
				"output":  `{"places":[{"name":"Blue Bottle"}]}`,
			},
		}),
		Tools: []json.RawMessage{
			mustMarshal(map[string]any{
				"type": "namespace",
				"name": "mcp__marble_curated_apps__",
				"tools": []map[string]any{
					{
						"type":        "function",
						"name":        "google_maps_scraper",
						"description": "Find places from Google Maps.",
						"parameters": map[string]any{
							"type": "object",
						},
					},
				},
			}),
		},
	}

	translated, registry, err := translateToAnthropic(request, proxyConfig{
		DefaultModel:     defaultClaudeModel,
		DefaultMaxTokens: defaultMaxTokens,
	})
	if err != nil {
		t.Fatalf("translateToAnthropic: %v", err)
	}

	route := registry.ByNamespacedFunctionKey[functionToolKey("mcp__marble_curated_apps__", "google_maps_scraper")]
	if route.ProviderName == "" {
		t.Fatalf("expected namespaced route, got %#v", route)
	}

	if translated.Messages[1].Role != "assistant" {
		t.Fatalf("expected assistant tool_use message, got %#v", translated.Messages[1])
	}
	if translated.Messages[1].Content[0]["name"] != route.ProviderName {
		t.Fatalf("expected translated tool name %q, got %#v", route.ProviderName, translated.Messages[1].Content[0]["name"])
	}
	if translated.Messages[2].Role != "user" || translated.Messages[2].Content[0]["type"] != "tool_result" {
		t.Fatalf("expected user tool_result message, got %#v", translated.Messages[2])
	}
}

func TestTranslateToAnthropicWithCustomToolCall(t *testing.T) {
	request := openAIResponsesRequest{
		Model: "claude-sonnet-4-20250514",
		Input: mustMarshal([]map[string]any{
			{
				"type":    "custom_tool_call",
				"name":    "apply_patch",
				"call_id": "call_apply_patch",
				"input":   "*** Begin Patch\n*** End Patch\n",
			},
			{
				"type":    "custom_tool_call_output",
				"call_id": "call_apply_patch",
				"output":  "applied",
			},
		}),
		Tools: []json.RawMessage{
			mustMarshal(map[string]any{
				"type":        "custom",
				"name":        "apply_patch",
				"description": "Apply a unified diff.",
				"format": map[string]any{
					"type":       "grammar",
					"syntax":     "lark",
					"definition": "start: anything",
				},
			}),
		},
	}

	translated, registry, err := translateToAnthropic(request, proxyConfig{
		DefaultModel:     defaultClaudeModel,
		DefaultMaxTokens: defaultMaxTokens,
	})
	if err != nil {
		t.Fatalf("translateToAnthropic: %v", err)
	}

	route := registry.ByCustomKey[customToolKey("", "apply_patch")]
	if route.Kind != "custom" {
		t.Fatalf("expected custom route, got %#v", route)
	}

	if translated.Messages[0].Role != "assistant" {
		t.Fatalf("expected assistant custom tool call, got %#v", translated.Messages[0])
	}

	toolInput, ok := translated.Messages[0].Content[0]["input"].(map[string]any)
	if !ok || toolInput["input"] != "*** Begin Patch\n*** End Patch\n" {
		t.Fatalf("expected wrapped custom tool input, got %#v", translated.Messages[0].Content[0]["input"])
	}

	if translated.Messages[1].Role != "user" || translated.Messages[1].Content[0]["type"] != "tool_result" {
		t.Fatalf("expected tool result message, got %#v", translated.Messages[1])
	}
}

func TestResolveAPIKeyRequiresAuthorizationHeader(t *testing.T) {
	t.Setenv("ANTHROPIC_API_KEY", "unselected-key")
	server := newProxyServer(proxyConfig{}, log.New(io.Discard, "", 0), http.DefaultClient)
	request := httptest.NewRequest(http.MethodPost, "/v1/responses", nil)
	if server.resolveAPIKey(request) != "" {
		t.Fatal("unauthenticated requests must not spend a local key")
	}
	request.Header.Set("Authorization", "Bearer header-key")
	if got := server.resolveAPIKey(request); got != "header-key" {
		t.Fatalf("expected authorization header key, got %q", got)
	}
}

func TestProxyStreamsAnthropicTextAsOpenAISSE(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("content-type", "text/event-stream")
		writer.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(writer, "event: message_start\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_start","message":{"id":"msg_123","type":"message","role":"assistant","model":"claude-sonnet-4-20250514","content":[],"usage":{"input_tokens":10,"output_tokens":1}}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: content_block_start\n")
		_, _ = io.WriteString(writer, `data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: content_block_delta\n")
		_, _ = io.WriteString(writer, `data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: content_block_stop\n")
		_, _ = io.WriteString(writer, `data: {"type":"content_block_stop","index":0}`+"\n\n")
		_, _ = io.WriteString(writer, "event: message_delta\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_delta","usage":{"input_tokens":10,"output_tokens":5}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: message_stop\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_stop"}`+"\n\n")
	}))
	defer upstream.Close()

	server := newProxyServer(proxyConfig{
		UpstreamBaseURL:    upstream.URL,
		AnthropicVersion:   defaultAnthropicVersion,
		DefaultModel:       defaultClaudeModel,
		DefaultMaxTokens:   defaultMaxTokens,
	}, log.New(io.Discard, "", 0), upstream.Client())

	requestBody := mustMarshal(map[string]any{
		"model":  "claude-sonnet-4-20250514",
		"stream": true,
		"input": []map[string]any{
			{
				"type": "message",
				"role": "user",
				"content": []map[string]any{
					{"type": "input_text", "text": "Say hello"},
				},
			},
		},
	})

	request := httptest.NewRequest(http.MethodPost, "/v1/responses", bytes.NewReader(requestBody))
	request.Header.Set("Authorization", "Bearer test-key")
	response := httptest.NewRecorder()

	server.handleResponses(response, request)

	body := response.Body.String()
	if !strings.Contains(body, "response.output_text.delta") {
		t.Fatalf("expected output_text delta event, got %s", body)
	}
	if !strings.Contains(body, "\"text\":\"Hello\"") {
		t.Fatalf("expected translated text, got %s", body)
	}
	if !strings.Contains(body, "response.completed") {
		t.Fatalf("expected completed event, got %s", body)
	}
}

func TestProxyStreamsAnthropicToolUseAsOpenAINamespacedFunctionCall(t *testing.T) {
	anthropicToolName := providerNamespacedToolName("marble_curated_apps", "google_maps_scraper")
	upstream := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("content-type", "text/event-stream")
		writer.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(writer, "event: message_start\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_start","message":{"id":"msg_456","type":"message","role":"assistant","model":"claude-sonnet-4-20250514","content":[],"usage":{"input_tokens":10,"output_tokens":1}}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: content_block_start\n")
		_, _ = io.WriteString(writer, `data: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"mcp_call_123","name":"`+anthropicToolName+`","input":{"searchTerm":"coffee"}}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: content_block_stop\n")
		_, _ = io.WriteString(writer, `data: {"type":"content_block_stop","index":0}`+"\n\n")
		_, _ = io.WriteString(writer, "event: message_delta\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_delta","usage":{"input_tokens":10,"output_tokens":5}}`+"\n\n")
		_, _ = io.WriteString(writer, "event: message_stop\n")
		_, _ = io.WriteString(writer, `data: {"type":"message_stop"}`+"\n\n")
	}))
	defer upstream.Close()

	server := newProxyServer(proxyConfig{
		UpstreamBaseURL:    upstream.URL,
		AnthropicVersion:   defaultAnthropicVersion,
		DefaultModel:       defaultClaudeModel,
		DefaultMaxTokens:   defaultMaxTokens,
	}, log.New(io.Discard, "", 0), upstream.Client())

	requestBody := mustMarshal(map[string]any{
		"model":  "claude-sonnet-4-20250514",
		"stream": true,
		"input": []map[string]any{
			{
				"type": "message",
				"role": "user",
				"content": []map[string]any{
					{"type": "input_text", "text": "Find coffee"},
				},
			},
		},
		"tools": []map[string]any{
			{
				"type": "namespace",
				"name": "mcp__marble_curated_apps__",
				"tools": []map[string]any{
					{
						"type":        "function",
						"name":        "google_maps_scraper",
						"description": "Find places from Google Maps.",
						"parameters": map[string]any{
							"type": "object",
						},
					},
				},
			},
		},
	})

	request := httptest.NewRequest(http.MethodPost, "/v1/responses", bytes.NewReader(requestBody))
	request.Header.Set("Authorization", "Bearer test-key")
	response := httptest.NewRecorder()

	server.handleResponses(response, request)

	body := response.Body.String()
	if !strings.Contains(body, "response.function_call_arguments.done") {
		t.Fatalf("expected function_call arguments done event, got %s", body)
	}
	if !strings.Contains(body, `"type":"function_call"`) {
		t.Fatalf("expected function_call output item, got %s", body)
	}
	if !strings.Contains(body, `"namespace":"mcp__marble_curated_apps__"`) {
		t.Fatalf("expected namespace in stream, got %s", body)
	}
	if !strings.Contains(body, `"name":"google_maps_scraper"`) {
		t.Fatalf("expected tool name in stream, got %s", body)
	}
}

func boolPtr(value bool) *bool {
	return &value
}
