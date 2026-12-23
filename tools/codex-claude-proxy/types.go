package main

import (
	"encoding/json"
	"fmt"
)

type openAIResponsesRequest struct {
	PreviousResponseID string            `json:"previous_response_id,omitempty"`
	Model              string            `json:"model"`
	Instructions       string            `json:"instructions,omitempty"`
	Input              json.RawMessage   `json:"input,omitempty"`
	Tools              []json.RawMessage `json:"tools,omitempty"`
	ToolChoice         any               `json:"tool_choice,omitempty"`
	ParallelToolCalls  *bool             `json:"parallel_tool_calls,omitempty"`
	Reasoning          any               `json:"reasoning,omitempty"`
	Store              bool              `json:"store,omitempty"`
	Stream             bool              `json:"stream,omitempty"`
	Include            []string          `json:"include,omitempty"`
	PromptCacheKey     string            `json:"prompt_cache_key,omitempty"`
	ClientMetadata     map[string]any    `json:"client_metadata,omitempty"`
}

type openAIInputItem struct {
	EncryptedContent  string          `json:"encrypted_content,omitempty"`
	Type              string          `json:"type"`
	Role              string          `json:"role,omitempty"`
	Content           json.RawMessage `json:"content,omitempty"`
	ID                string          `json:"id,omitempty"`
	Name              string          `json:"name,omitempty"`
	Namespace         string          `json:"namespace,omitempty"`
	Input             string          `json:"input,omitempty"`
	Arguments         string          `json:"arguments,omitempty"`
	CallID            string          `json:"call_id,omitempty"`
	ServerLabel       string          `json:"server_label,omitempty"`
	ApprovalRequestID string          `json:"approval_request_id,omitempty"`
	Status            string          `json:"status,omitempty"`
	Error             string          `json:"error,omitempty"`
	Output            any             `json:"output,omitempty"`
}

type openAIContentPart struct {
	Type     string `json:"type"`
	Text     string `json:"text,omitempty"`
	ImageURL any    `json:"image_url,omitempty"`
	URL      string `json:"url,omitempty"`
	Detail   string `json:"detail,omitempty"`
}

type openAIToolDefinition struct {
	Type              string            `json:"type"`
	Name              string            `json:"name,omitempty"`
	Description       string            `json:"description,omitempty"`
	Parameters        json.RawMessage   `json:"parameters,omitempty"`
	ExternalWebAccess bool              `json:"external_web_access,omitempty"`
	Strict            bool              `json:"strict,omitempty"`
	Format            json.RawMessage   `json:"format,omitempty"`
	Tools             []json.RawMessage `json:"tools,omitempty"`
}

type openAIToolRoute struct {
	Kind         string
	ProviderName string
	OpenAIName   string
	ServerLabel  string
	Namespace    string
}

type openAIToolRegistry struct {
	ByProviderName          map[string]openAIToolRoute
	ByFunctionName          map[string]openAIToolRoute
	ByNamespacedFunctionKey map[string]openAIToolRoute
	ByCustomKey             map[string]openAIToolRoute
	ByMCPKey                map[string]openAIToolRoute
}

type anthropicMessagesRequest struct {
	Model      string             `json:"model"`
	System     string             `json:"system,omitempty"`
	Messages   []anthropicMessage `json:"messages"`
	Tools      []map[string]any   `json:"tools,omitempty"`
	ToolChoice map[string]any     `json:"tool_choice,omitempty"`
	MaxTokens  int                `json:"max_tokens"`
	Stream     bool               `json:"stream,omitempty"`
}

type anthropicMessage struct {
	Role    string           `json:"role"`
	Content []map[string]any `json:"content"`
}

type anthropicUsage struct {
	InputTokens  int `json:"input_tokens"`
	OutputTokens int `json:"output_tokens"`
}

type anthropicResponseEnvelope struct {
	Type         string                 `json:"type"`
	Message      *anthropicMessageData  `json:"message,omitempty"`
	Index        int                    `json:"index,omitempty"`
	ContentBlock *anthropicContentBlock `json:"content_block,omitempty"`
	Delta        *anthropicDelta        `json:"delta,omitempty"`
	Usage        *anthropicUsage        `json:"usage,omitempty"`
	Error        *anthropicErrorPayload `json:"error,omitempty"`
}

type anthropicMessageData struct {
	ID           string                  `json:"id,omitempty"`
	Type         string                  `json:"type,omitempty"`
	Role         string                  `json:"role,omitempty"`
	Content      []anthropicContentBlock `json:"content,omitempty"`
	Model        string                  `json:"model,omitempty"`
	StopReason   string                  `json:"stop_reason,omitempty"`
	StopSequence string                  `json:"stop_sequence,omitempty"`
	Usage        *anthropicUsage         `json:"usage,omitempty"`
}

type anthropicContentBlock struct {
	Type  string          `json:"type"`
	Text  string          `json:"text,omitempty"`
	ID    string          `json:"id,omitempty"`
	Name  string          `json:"name,omitempty"`
	Input json.RawMessage `json:"input,omitempty"`
}

type anthropicDelta struct {
	Type         string `json:"type"`
	Text         string `json:"text,omitempty"`
	PartialJSON  string `json:"partial_json,omitempty"`
	StopReason   string `json:"stop_reason,omitempty"`
	StopSequence string `json:"stop_sequence,omitempty"`
}

type anthropicErrorPayload struct {
	Type    string `json:"type,omitempty"`
	Message string `json:"message,omitempty"`
}

type openAIStreamState struct {
	ResponseID        string
	Model             string
	CreatedAt         int64
	OutputItems       map[int]any
	CurrentTextGroup  *openAITextGroup
	TextBlocks        map[int]*openAITextPart
	FunctionCalls     map[int]*openAIFunctionCall
	CustomToolCalls   map[int]*openAICustomToolCall
	MCPCalls          map[int]*openAIMCPCall
	NextOutputIndex   int
	SequenceNumber    int
	Usage             anthropicUsage
	ParallelToolCalls bool
	ToolChoice        any
	ToolRegistry      openAIToolRegistry
}

type openAITextGroup struct {
	ItemID      string
	OutputIndex int
	Parts       []*openAITextPart
}

type openAITextPart struct {
	ContentIndex int
	Text         string
}

type openAIFunctionCall struct {
	ItemID      string
	OutputIndex int
	CallID      string
	Name        string
	Namespace   string
	Arguments   string
}

type openAICustomToolCall struct {
	ItemID       string
	OutputIndex  int
	CallID       string
	Name         string
	Namespace    string
	Input        string
	RawInputJSON string
}

type openAIMCPCall struct {
	ItemID      string
	OutputIndex int
	ServerLabel string
	Name        string
	Arguments   string
	ApprovalID  string
	Error       string
	Output      string
	FinalStatus string
}

type openAIErrorResponse struct {
	Error openAIErrorBody `json:"error"`
}

type openAIErrorBody struct {
	Message string `json:"message"`
	Type    string `json:"type,omitempty"`
	Code    string `json:"code,omitempty"`
}

func parseOpenAIInputItems(raw json.RawMessage) ([]openAIInputItem, error) {
	if len(raw) == 0 {
		return nil, nil
	}

	if raw[0] == '"' {
		var value string
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, err
		}
		return []openAIInputItem{
			{
				Type: "message",
				Role: "user",
				Content: mustMarshal([]openAIContentPart{
					{Type: "input_text", Text: value},
				}),
			},
		}, nil
	}

	var items []openAIInputItem
	if err := json.Unmarshal(raw, &items); err != nil {
		return nil, err
	}

	return items, nil
}

func parseOpenAIContentParts(raw json.RawMessage) ([]openAIContentPart, error) {
	if len(raw) == 0 {
		return nil, nil
	}

	if raw[0] == '"' {
		var value string
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, err
		}
		return []openAIContentPart{{Type: "input_text", Text: value}}, nil
	}

	var parts []openAIContentPart
	if err := json.Unmarshal(raw, &parts); err != nil {
		return nil, err
	}

	return parts, nil
}

func parseOpenAIToolDefinition(raw json.RawMessage) (openAIToolDefinition, error) {
	var tool openAIToolDefinition
	err := json.Unmarshal(raw, &tool)
	return tool, err
}

func mustMarshal(value any) json.RawMessage {
	bytes, err := json.Marshal(value)
	if err != nil {
		panic(fmt.Sprintf("marshal failed: %v", err))
	}
	return bytes
}

// providerToolCall is the common tool-call input to Responses event emission.
type providerToolCall struct {
	ID    string
	Name  string
	Input json.RawMessage
}
