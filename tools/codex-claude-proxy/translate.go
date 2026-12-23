package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"regexp"
	"sort"
	"strings"
	"time"
)

var dataURLPattern = regexp.MustCompile(`^data:(image/[A-Za-z0-9.+-]+);base64,(.+)$`)

func translateToAnthropic(request openAIResponsesRequest, cfg proxyConfig) (anthropicMessagesRequest, openAIToolRegistry, error) {
	inputItems, err := parseOpenAIInputItems(request.Input)
	if err != nil {
		return anthropicMessagesRequest{}, openAIToolRegistry{}, fmt.Errorf("parse input: %w", err)
	}

	tools, registry, err := translateTools(request.Tools)
	if err != nil {
		return anthropicMessagesRequest{}, openAIToolRegistry{}, err
	}

	systemParts := make([]string, 0, 4)
	if strings.TrimSpace(request.Instructions) != "" {
		systemParts = append(systemParts, strings.TrimSpace(request.Instructions))
	}

	messages := make([]anthropicMessage, 0, len(inputItems))
	for _, item := range inputItems {
		switch item.Type {
		case "message":
			parts, err := parseOpenAIContentParts(item.Content)
			if err != nil {
				return anthropicMessagesRequest{}, openAIToolRegistry{}, fmt.Errorf("parse message content: %w", err)
			}

			if item.Role == "developer" || item.Role == "system" {
				systemText := contentPartsToPlainText(parts)
				if strings.TrimSpace(systemText) != "" {
					systemParts = append(systemParts, strings.TrimSpace(systemText))
				}
				continue
			}

			blocks, err := translateMessageContent(parts)
			if err != nil {
				return anthropicMessagesRequest{}, openAIToolRegistry{}, err
			}
			appendAnthropicMessage(&messages, item.Role, blocks, false)
		case "function_call":
			block, err := translateFunctionCallItem(item, registry)
			if err != nil {
				return anthropicMessagesRequest{}, openAIToolRegistry{}, err
			}
			appendAnthropicMessage(&messages, "assistant", []map[string]any{block}, true)
		case "function_call_output":
			block := map[string]any{
				"type":        "tool_result",
				"tool_use_id": item.CallID,
				"content":     normalizeToolResultContent(item.Output),
			}
			appendAnthropicMessage(&messages, "user", []map[string]any{block}, true)
		case "custom_tool_call":
			block, err := translateCustomToolCallItem(item, registry)
			if err != nil {
				return anthropicMessagesRequest{}, openAIToolRegistry{}, err
			}
			appendAnthropicMessage(&messages, "assistant", []map[string]any{block}, true)
		case "custom_tool_call_output":
			block := map[string]any{
				"type":        "tool_result",
				"tool_use_id": item.CallID,
				"content":     normalizeToolResultContent(item.Output),
			}
			appendAnthropicMessage(&messages, "user", []map[string]any{block}, true)
		case "mcp_call":
			blocks, err := translateMCPCallItem(item, registry)
			if err != nil {
				return anthropicMessagesRequest{}, openAIToolRegistry{}, err
			}
			for _, translated := range blocks {
				appendAnthropicMessage(&messages, translated.role, translated.blocks, true)
			}
		default:
			return anthropicMessagesRequest{}, openAIToolRegistry{}, fmt.Errorf("unsupported OpenAI input item type %q", item.Type)
		}
	}

	toolChoice, err := translateToolChoice(request.ToolChoice, request.ParallelToolCalls, registry)
	if err != nil {
		return anthropicMessagesRequest{}, openAIToolRegistry{}, err
	}

	model := strings.TrimSpace(request.Model)
	if model == "" {
		model = cfg.DefaultModel
	}

	maxTokens := cfg.DefaultMaxTokens
	if maxTokens < 1024 {
		maxTokens = defaultMaxTokens
	}

	result := anthropicMessagesRequest{
		Model:      model,
		System:     strings.Join(systemParts, "\n\n"),
		Messages:   messages,
		Tools:      tools,
		ToolChoice: toolChoice,
		MaxTokens:  maxTokens,
		Stream:     request.Stream,
	}

	if len(result.Tools) == 0 {
		result.ToolChoice = nil
	}

	return result, registry, nil
}

func translateTools(rawTools []json.RawMessage) ([]map[string]any, openAIToolRegistry, error) {
	result := make([]map[string]any, 0, len(rawTools))
	registry := openAIToolRegistry{
		ByProviderName:          map[string]openAIToolRoute{},
		ByFunctionName:          map[string]openAIToolRoute{},
		ByNamespacedFunctionKey: map[string]openAIToolRoute{},
		ByCustomKey:             map[string]openAIToolRoute{},
		ByMCPKey:                map[string]openAIToolRoute{},
	}

	for _, rawTool := range rawTools {
		tool, err := parseOpenAIToolDefinition(rawTool)
		if err != nil {
			return nil, openAIToolRegistry{}, fmt.Errorf("parse tool definition: %w", err)
		}

		switch tool.Type {
		case "function":
			inputSchema := map[string]any{
				"type": "object",
			}
			if len(tool.Parameters) > 0 {
				if err := json.Unmarshal(tool.Parameters, &inputSchema); err != nil {
					return nil, openAIToolRegistry{}, fmt.Errorf("parse tool schema for %s: %w", tool.Name, err)
				}
			}

			route := openAIToolRoute{
				Kind:         "function",
				ProviderName: tool.Name,
				OpenAIName:   tool.Name,
			}
			registry.ByProviderName[route.ProviderName] = route
			registry.ByFunctionName[route.OpenAIName] = route

			result = append(result, map[string]any{
				"name":         route.ProviderName,
				"description":  tool.Description,
				"input_schema": inputSchema,
			})
		case "custom":
			route := openAIToolRoute{
				Kind:         "custom",
				ProviderName: providerCustomToolName("", tool.Name),
				OpenAIName:   tool.Name,
			}
			registry.ByProviderName[route.ProviderName] = route
			registry.ByCustomKey[customToolKey("", route.OpenAIName)] = route

			result = append(result, map[string]any{
				"name":         route.ProviderName,
				"description":  customToolDescription(tool),
				"input_schema": customToolInputSchema(),
			})
		case "namespace":
			serverLabel := namespaceServerLabel(tool.Name)
			for _, rawNestedTool := range tool.Tools {
				nestedTool, err := parseOpenAIToolDefinition(rawNestedTool)
				if err != nil {
					return nil, openAIToolRegistry{}, fmt.Errorf("parse namespace tool %s: %w", tool.Name, err)
				}
				switch nestedTool.Type {
				case "function":
					inputSchema := map[string]any{
						"type": "object",
					}
					if len(nestedTool.Parameters) > 0 {
						if err := json.Unmarshal(nestedTool.Parameters, &inputSchema); err != nil {
							return nil, openAIToolRegistry{}, fmt.Errorf("parse tool schema for %s.%s: %w", serverLabel, nestedTool.Name, err)
						}
					}

					route := openAIToolRoute{
						Kind:         "function",
						ProviderName: providerNamespacedToolName(serverLabel, nestedTool.Name),
						OpenAIName:   nestedTool.Name,
						ServerLabel:  serverLabel,
						Namespace:    tool.Name,
					}
					registry.ByProviderName[route.ProviderName] = route
					registry.ByNamespacedFunctionKey[functionToolKey(route.Namespace, route.OpenAIName)] = route
					registry.ByMCPKey[mcpToolKey(serverLabel, nestedTool.Name)] = route

					result = append(result, map[string]any{
						"name":         route.ProviderName,
						"description":  nestedTool.Description,
						"input_schema": inputSchema,
					})
				case "custom":
					route := openAIToolRoute{
						Kind:         "custom",
						ProviderName: providerCustomToolName(tool.Name, nestedTool.Name),
						OpenAIName:   nestedTool.Name,
						Namespace:    tool.Name,
					}
					registry.ByProviderName[route.ProviderName] = route
					registry.ByCustomKey[customToolKey(route.Namespace, route.OpenAIName)] = route

					result = append(result, map[string]any{
						"name":         route.ProviderName,
						"description":  customToolDescription(nestedTool),
						"input_schema": customToolInputSchema(),
					})
				default:
					return nil, openAIToolRegistry{}, fmt.Errorf("unsupported OpenAI namespace tool type %q", nestedTool.Type)
				}
			}
		case "web_search":
			if !tool.ExternalWebAccess {
				continue
			}

			result = append(result, map[string]any{
				"type":     "web_search_20250305",
				"name":     "web_search",
				"max_uses": 5,
			})
		default:
			return nil, openAIToolRegistry{}, fmt.Errorf("unsupported OpenAI tool type %q", tool.Type)
		}
	}

	return result, registry, nil
}

func translateToolChoice(value any, parallelToolCalls *bool, registry openAIToolRegistry) (map[string]any, error) {
	if value == nil {
		return nil, nil
	}

	disableParallel := parallelToolCalls != nil && !*parallelToolCalls
	makeChoice := func(kind string) map[string]any {
		choice := map[string]any{"type": kind}
		if kind == "auto" && disableParallel {
			choice["disable_parallel_tool_use"] = true
		}
		return choice
	}

	switch typed := value.(type) {
	case string:
		switch typed {
		case "auto":
			return makeChoice("auto"), nil
		case "none":
			return map[string]any{"type": "none"}, nil
		case "required":
			return map[string]any{"type": "any"}, nil
		default:
			return nil, fmt.Errorf("unsupported string tool_choice %q", typed)
		}
	case map[string]any:
		kind, _ := typed["type"].(string)
		switch kind {
		case "auto":
			return makeChoice("auto"), nil
		case "none":
			return map[string]any{"type": "none"}, nil
		case "required", "any":
			return map[string]any{"type": "any"}, nil
		case "function":
			name, _ := typed["name"].(string)
			namespace, _ := typed["namespace"].(string)
			if strings.TrimSpace(namespace) != "" {
				route, ok := registry.ByNamespacedFunctionKey[functionToolKey(namespace, name)]
				if !ok {
					return nil, fmt.Errorf("unsupported namespaced function tool_choice %q/%q", namespace, name)
				}
				return map[string]any{"type": "tool", "name": route.ProviderName}, nil
			}
			if route, ok := registry.ByFunctionName[strings.TrimSpace(name)]; ok {
				return map[string]any{"type": "tool", "name": route.ProviderName}, nil
			}
			return map[string]any{"type": "tool", "name": name}, nil
		case "custom":
			name, _ := typed["name"].(string)
			namespace, _ := typed["namespace"].(string)
			route, ok := registry.ByCustomKey[customToolKey(namespace, name)]
			if !ok {
				return nil, fmt.Errorf("unsupported custom tool_choice %q/%q", namespace, name)
			}
			return map[string]any{"type": "tool", "name": route.ProviderName}, nil
		case "mcp":
			serverLabel, _ := typed["server_label"].(string)
			name, _ := typed["name"].(string)
			route, ok := registry.ByMCPKey[mcpToolKey(serverLabel, name)]
			if !ok {
				return nil, fmt.Errorf("unsupported mcp tool_choice %q/%q", serverLabel, name)
			}
			return map[string]any{"type": "tool", "name": route.ProviderName}, nil
		case "tool":
			name, _ := typed["name"].(string)
			return map[string]any{"type": "tool", "name": name}, nil
		default:
			return nil, fmt.Errorf("unsupported object tool_choice type %q", kind)
		}
	default:
		return nil, fmt.Errorf("unsupported tool_choice payload")
	}
}

type translatedAnthropicMessage struct {
	role   string
	blocks []map[string]any
}

func translateCustomToolCallItem(item openAIInputItem, registry openAIToolRegistry) (map[string]any, error) {
	route, ok := registry.ByCustomKey[customToolKey(item.Namespace, item.Name)]
	if !ok {
		return nil, fmt.Errorf("unknown custom tool %q/%q", item.Namespace, item.Name)
	}

	callID := strings.TrimSpace(item.CallID)
	if callID == "" {
		callID = fmt.Sprintf("custom_%d", time.Now().UnixNano())
	}

	return map[string]any{
		"type": "tool_use",
		"id":   callID,
		"name": route.ProviderName,
		"input": map[string]any{
			"input": item.Input,
		},
	}, nil
}

func translateMCPCallItem(item openAIInputItem, registry openAIToolRegistry) ([]translatedAnthropicMessage, error) {
	route, ok := registry.ByMCPKey[mcpToolKey(item.ServerLabel, item.Name)]
	if !ok {
		return nil, fmt.Errorf("unknown mcp tool %q/%q", item.ServerLabel, item.Name)
	}

	input := map[string]any{}
	if strings.TrimSpace(item.Arguments) != "" {
		if err := json.Unmarshal([]byte(item.Arguments), &input); err != nil {
			return nil, fmt.Errorf("parse mcp_call arguments for %s/%s: %w", item.ServerLabel, item.Name, err)
		}
	}

	callID := strings.TrimSpace(item.ID)
	if callID == "" {
		callID = fmt.Sprintf("mcp_%d", time.Now().UnixNano())
	}

	result := []translatedAnthropicMessage{
		{
			role: "assistant",
			blocks: []map[string]any{
				{
					"type":  "tool_use",
					"id":    callID,
					"name":  route.ProviderName,
					"input": input,
				},
			},
		},
	}

	hasResult := item.Output != nil || strings.TrimSpace(item.Error) != "" || isTerminalMCPStatus(item.Status)
	if !hasResult {
		return result, nil
	}

	toolResult := map[string]any{
		"type":        "tool_result",
		"tool_use_id": callID,
	}
	if strings.TrimSpace(item.Error) != "" {
		toolResult["is_error"] = true
		if item.Output == nil {
			toolResult["content"] = item.Error
		} else {
			toolResult["content"] = normalizeToolResultContent(item.Output)
		}
	} else {
		toolResult["content"] = normalizeToolResultContent(item.Output)
	}

	result = append(result, translatedAnthropicMessage{
		role:   "user",
		blocks: []map[string]any{toolResult},
	})
	return result, nil
}

func isTerminalMCPStatus(status string) bool {
	switch strings.TrimSpace(status) {
	case "completed", "failed", "incomplete":
		return true
	default:
		return false
	}
}

func namespaceServerLabel(name string) string {
	label := strings.TrimSpace(name)
	label = strings.TrimPrefix(label, "mcp__")
	label = strings.TrimSuffix(label, "__")
	label = strings.Trim(label, "_")
	if label == "" {
		return "mcp"
	}
	return label
}

func mcpToolKey(serverLabel, name string) string {
	return strings.TrimSpace(serverLabel) + "\x00" + strings.TrimSpace(name)
}

func functionToolKey(namespace, name string) string {
	return strings.TrimSpace(namespace) + "\x00" + strings.TrimSpace(name)
}

func customToolKey(namespace, name string) string {
	return strings.TrimSpace(namespace) + "\x00" + strings.TrimSpace(name)
}

func providerNamespacedToolName(serverLabel, name string) string {
	base := strings.Trim(strings.Join([]string{
		"mcp",
		sanitizeToolNameComponent(serverLabel),
		sanitizeToolNameComponent(name),
	}, "_"), "_")
	if base == "" {
		base = "mcp_tool"
	}
	// Reserve space for a hash only when a name exceeds the provider limit.
	// Hashing valid names makes connector instructions refer to a different tool.
	if len(base) <= 64 {
		return base
	}

	hasher := fnv.New32a()
	_, _ = hasher.Write([]byte(serverLabel))
	_, _ = hasher.Write([]byte{0})
	_, _ = hasher.Write([]byte(name))
	suffix := fmt.Sprintf("%08x", hasher.Sum32())
	prefix := strings.TrimRight(base[:54], "_")
	if prefix == "" {
		prefix = "mcp"
	}
	return prefix + "_" + suffix
}

func providerCustomToolName(namespace, name string) string {
	if strings.TrimSpace(namespace) == "" {
		return strings.TrimSpace(name)
	}
	return providerNamespacedToolName(namespaceServerLabel(namespace), name)
}

func customToolInputSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"input": map[string]any{
				"type":        "string",
				"description": "Raw custom tool input.",
			},
		},
		"required": []string{"input"},
	}
}

func customToolDescription(tool openAIToolDefinition) string {
	description := strings.TrimSpace(tool.Description)
	if description == "" {
		description = fmt.Sprintf("Run the custom tool %q.", tool.Name)
	}

	suffixParts := []string{
		`Return the raw tool payload in the "input" string field.`,
	}

	if format := strings.TrimSpace(customToolFormatSummary(tool.Format)); format != "" {
		suffixParts = append(suffixParts, format)
	}

	return description + "\n\n" + strings.Join(suffixParts, "\n\n")
}

func customToolFormatSummary(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}

	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		return ""
	}

	formatType, _ := payload["type"].(string)
	switch formatType {
	case "grammar":
		syntax, _ := payload["syntax"].(string)
		definition, _ := payload["definition"].(string)
		if strings.TrimSpace(definition) == "" {
			return ""
		}
		if strings.TrimSpace(syntax) == "" {
			return "Required grammar:\n" + definition
		}
		return fmt.Sprintf("Required grammar (%s):\n%s", syntax, definition)
	default:
		return ""
	}
}

func sanitizeToolNameComponent(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "tool"
	}

	var builder strings.Builder
	lastUnderscore := false
	for _, char := range value {
		switch {
		case char >= 'a' && char <= 'z', char >= 'A' && char <= 'Z', char >= '0' && char <= '9':
			builder.WriteRune(char)
			lastUnderscore = false
		case char == '_' || char == '-':
			if !lastUnderscore {
				builder.WriteRune(char)
				lastUnderscore = true
			}
		default:
			if !lastUnderscore {
				builder.WriteRune('_')
				lastUnderscore = true
			}
		}
	}

	sanitized := strings.Trim(builder.String(), "_-")
	if sanitized == "" {
		return "tool"
	}
	return sanitized
}

func translateMessageContent(parts []openAIContentPart) ([]map[string]any, error) {
	blocks := make([]map[string]any, 0, len(parts))
	for _, part := range parts {
		switch part.Type {
		case "input_text", "output_text", "text":
			blocks = append(blocks, map[string]any{
				"type": "text",
				"text": part.Text,
			})
		case "input_image", "image":
			source, err := normalizeImageSource(part.ImageURL)
			if err != nil {
				return nil, err
			}
			blocks = append(blocks, map[string]any{
				"type":   "image",
				"source": source,
			})
		default:
			return nil, fmt.Errorf("unsupported OpenAI content part type %q", part.Type)
		}
	}

	return blocks, nil
}

func contentPartsToPlainText(parts []openAIContentPart) string {
	lines := make([]string, 0, len(parts))
	for _, part := range parts {
		switch part.Type {
		case "input_text", "output_text", "text":
			if strings.TrimSpace(part.Text) != "" {
				lines = append(lines, part.Text)
			}
		case "input_image", "image":
			url, _ := imageURLString(part.ImageURL)
			if url != "" {
				lines = append(lines, fmt.Sprintf("[image: %s]", url))
			}
		}
	}
	return strings.Join(lines, "\n")
}

func translateFunctionCallItem(item openAIInputItem, registry openAIToolRegistry) (map[string]any, error) {
	input := map[string]any{}
	if strings.TrimSpace(item.Arguments) != "" {
		if err := json.Unmarshal([]byte(item.Arguments), &input); err != nil {
			return nil, fmt.Errorf("parse function_call arguments for %s: %w", item.Name, err)
		}
	}

	callID := strings.TrimSpace(item.CallID)
	if callID == "" {
		callID = fmt.Sprintf("toolu_%d", time.Now().UnixNano())
	}

	anthropicName := item.Name
	namespace := strings.TrimSpace(item.Namespace)
	switch {
	case namespace != "":
		route, ok := registry.ByNamespacedFunctionKey[functionToolKey(namespace, item.Name)]
		if !ok {
			return nil, fmt.Errorf("unknown namespaced function %q/%q", namespace, item.Name)
		}
		anthropicName = route.ProviderName
	case strings.TrimSpace(item.Name) != "":
		if route, ok := registry.ByFunctionName[strings.TrimSpace(item.Name)]; ok {
			anthropicName = route.ProviderName
		}
	}

	return map[string]any{
		"type":  "tool_use",
		"id":    callID,
		"name":  anthropicName,
		"input": input,
	}, nil
}

func extractCustomToolInput(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "null" {
		return "", nil
	}

	if raw[0] == '"' {
		var value string
		if err := json.Unmarshal([]byte(raw), &value); err != nil {
			return "", err
		}
		return value, nil
	}

	var payload map[string]any
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return "", err
	}
	if input, ok := payload["input"].(string); ok {
		return input, nil
	}
	return "", nil
}

func normalizeToolResultContent(value any) any {
	switch typed := value.(type) {
	case nil:
		return ""
	case string:
		return typed
	default:
		bytes, err := json.Marshal(typed)
		if err != nil {
			return fmt.Sprintf("%v", typed)
		}
		return string(bytes)
	}
}

func appendAnthropicMessage(messages *[]anthropicMessage, role string, blocks []map[string]any, mergeIfConsecutive bool) {
	if len(blocks) == 0 {
		return
	}

	if mergeIfConsecutive && len(*messages) > 0 {
		last := &(*messages)[len(*messages)-1]
		if last.Role == role {
			last.Content = append(last.Content, blocks...)
			return
		}
	}

	*messages = append(*messages, anthropicMessage{
		Role:    role,
		Content: blocks,
	})
}

func normalizeImageSource(raw any) (map[string]any, error) {
	url, ok := imageURLString(raw)
	if !ok || strings.TrimSpace(url) == "" {
		return nil, fmt.Errorf("unsupported image payload")
	}

	if matches := dataURLPattern.FindStringSubmatch(url); len(matches) == 3 {
		mediaType := matches[1]
		data := matches[2]
		if _, err := base64.StdEncoding.DecodeString(data); err != nil {
			return nil, fmt.Errorf("invalid image data URL: %w", err)
		}
		return map[string]any{
			"type":       "base64",
			"media_type": mediaType,
			"data":       data,
		}, nil
	}

	return map[string]any{
		"type": "url",
		"url":  url,
	}, nil
}

func imageURLString(raw any) (string, bool) {
	switch typed := raw.(type) {
	case string:
		return typed, true
	case map[string]any:
		if url, ok := typed["url"].(string); ok {
			return url, true
		}
		if url, ok := typed["image_url"].(string); ok {
			return url, true
		}
	default:
	}
	return "", false
}

func newOpenAIStreamState(request openAIResponsesRequest, registry openAIToolRegistry) *openAIStreamState {
	model := strings.TrimSpace(request.Model)
	if model == "" {
		model = defaultClaudeModel
	}

	return &openAIStreamState{
		ResponseID:        fmt.Sprintf("resp_%d", time.Now().UnixNano()),
		Model:             model,
		CreatedAt:         time.Now().Unix(),
		OutputItems:       map[int]any{},
		TextBlocks:        map[int]*openAITextPart{},
		FunctionCalls:     map[int]*openAIFunctionCall{},
		CustomToolCalls:   map[int]*openAICustomToolCall{},
		MCPCalls:          map[int]*openAIMCPCall{},
		SequenceNumber:    1,
		ParallelToolCalls: request.ParallelToolCalls != nil && *request.ParallelToolCalls,
		ToolChoice:        request.ToolChoice,
		ToolRegistry:      registry,
	}
}

func (state *openAIStreamState) nextSequence() int {
	value := state.SequenceNumber
	state.SequenceNumber++
	return value
}

func (state *openAIStreamState) beginTextBlock(blockIndex int, eventWriter func(map[string]any) error) error {
	if state.CurrentTextGroup == nil {
		state.CurrentTextGroup = &openAITextGroup{
			ItemID:      fmt.Sprintf("msg_%d", time.Now().UnixNano()),
			OutputIndex: state.NextOutputIndex,
		}
		state.NextOutputIndex++

		if err := eventWriter(map[string]any{
			"type":         "response.output_item.added",
			"output_index": state.CurrentTextGroup.OutputIndex,
			"item": map[string]any{
				"id":      state.CurrentTextGroup.ItemID,
				"type":    "message",
				"status":  "in_progress",
				"role":    "assistant",
				"content": []any{},
			},
			"sequence_number": state.nextSequence(),
		}); err != nil {
			return err
		}
	}

	part := &openAITextPart{
		ContentIndex: len(state.CurrentTextGroup.Parts),
	}
	state.CurrentTextGroup.Parts = append(state.CurrentTextGroup.Parts, part)
	state.TextBlocks[blockIndex] = part

	return eventWriter(map[string]any{
		"type":          "response.content_part.added",
		"item_id":       state.CurrentTextGroup.ItemID,
		"output_index":  state.CurrentTextGroup.OutputIndex,
		"content_index": part.ContentIndex,
		"part": map[string]any{
			"type":        "output_text",
			"text":        "",
			"annotations": []any{},
		},
		"sequence_number": state.nextSequence(),
	})
}

func (state *openAIStreamState) finalizeCurrentTextGroup(eventWriter func(map[string]any) error) error {
	if state.CurrentTextGroup == nil {
		return nil
	}

	content := make([]map[string]any, 0, len(state.CurrentTextGroup.Parts))
	for _, part := range state.CurrentTextGroup.Parts {
		content = append(content, map[string]any{
			"type":        "output_text",
			"text":        part.Text,
			"annotations": []any{},
		})
	}

	item := map[string]any{
		"id":      state.CurrentTextGroup.ItemID,
		"type":    "message",
		"status":  "completed",
		"role":    "assistant",
		"content": content,
	}

	state.OutputItems[state.CurrentTextGroup.OutputIndex] = item

	err := eventWriter(map[string]any{
		"type":            "response.output_item.done",
		"output_index":    state.CurrentTextGroup.OutputIndex,
		"item":            item,
		"sequence_number": state.nextSequence(),
	})
	state.CurrentTextGroup = nil
	return err
}

func (state *openAIStreamState) beginToolCall(blockIndex int, block providerToolCall, eventWriter func(map[string]any) error) error {
	if err := state.finalizeCurrentTextGroup(eventWriter); err != nil {
		return err
	}

	if route, ok := state.ToolRegistry.ByProviderName[block.Name]; ok && route.Kind == "mcp" {
		return state.beginMCPCall(blockIndex, block, route, eventWriter)
	}
	if route, ok := state.ToolRegistry.ByProviderName[block.Name]; ok && route.Kind == "custom" {
		return state.beginCustomToolCall(blockIndex, block, route, eventWriter)
	}
	return state.beginFunctionCall(blockIndex, block, eventWriter)
}

func (state *openAIStreamState) beginFunctionCall(blockIndex int, block providerToolCall, eventWriter func(map[string]any) error) error {
	callID := strings.TrimSpace(block.ID)
	if callID == "" {
		callID = fmt.Sprintf("call_%d", time.Now().UnixNano())
	}

	name := block.Name
	namespace := ""
	if route, ok := state.ToolRegistry.ByProviderName[block.Name]; ok && route.OpenAIName != "" {
		name = route.OpenAIName
		namespace = route.Namespace
	}

	item := &openAIFunctionCall{
		ItemID:      fmt.Sprintf("fc_%s", sanitizeIdentifier(callID)),
		OutputIndex: state.NextOutputIndex,
		CallID:      callID,
		Name:        name,
		Namespace:   namespace,
		Arguments:   "",
	}
	state.NextOutputIndex++
	state.FunctionCalls[blockIndex] = item

	outputItem := map[string]any{
		"id":        item.ItemID,
		"type":      "function_call",
		"call_id":   item.CallID,
		"name":      item.Name,
		"arguments": "",
	}
	if item.Namespace != "" {
		outputItem["namespace"] = item.Namespace
	}

	if err := eventWriter(map[string]any{
		"type":            "response.output_item.added",
		"output_index":    item.OutputIndex,
		"item":            outputItem,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	if len(block.Input) > 0 && string(block.Input) != "null" && string(block.Input) != "{}" {
		item.Arguments = strings.TrimSpace(string(block.Input))
		return eventWriter(map[string]any{
			"type":            "response.function_call_arguments.delta",
			"item_id":         item.ItemID,
			"output_index":    item.OutputIndex,
			"delta":           item.Arguments,
			"sequence_number": state.nextSequence(),
		})
	}

	return nil
}

func (state *openAIStreamState) beginCustomToolCall(blockIndex int, block providerToolCall, route openAIToolRoute, eventWriter func(map[string]any) error) error {
	callID := strings.TrimSpace(block.ID)
	if callID == "" {
		callID = fmt.Sprintf("custom_%d", time.Now().UnixNano())
	}

	item := &openAICustomToolCall{
		ItemID:       fmt.Sprintf("ctc_%s", sanitizeIdentifier(callID)),
		OutputIndex:  state.NextOutputIndex,
		CallID:       callID,
		Name:         route.OpenAIName,
		Namespace:    route.Namespace,
		Input:        "",
		RawInputJSON: "",
	}
	state.NextOutputIndex++
	state.CustomToolCalls[blockIndex] = item

	if err := eventWriter(map[string]any{
		"type":         "response.output_item.added",
		"output_index": item.OutputIndex,
		"item": map[string]any{
			"id":        item.ItemID,
			"type":      "custom_tool_call",
			"call_id":   item.CallID,
			"name":      item.Name,
			"input":     "",
			"namespace": item.Namespace,
		},
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	if len(block.Input) == 0 || string(block.Input) == "null" {
		return nil
	}

	item.RawInputJSON = strings.TrimSpace(string(block.Input))
	input, err := extractCustomToolInput(item.RawInputJSON)
	if err != nil {
		return nil
	}
	item.Input = input
	if item.Input == "" {
		return nil
	}

	return eventWriter(map[string]any{
		"type":            "response.custom_tool_call_input.delta",
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"delta":           item.Input,
		"sequence_number": state.nextSequence(),
	})
}

func (state *openAIStreamState) beginMCPCall(blockIndex int, block providerToolCall, route openAIToolRoute, eventWriter func(map[string]any) error) error {
	callID := strings.TrimSpace(block.ID)
	if callID == "" {
		callID = fmt.Sprintf("mcp_%d", time.Now().UnixNano())
	}

	item := &openAIMCPCall{
		ItemID:      callID,
		OutputIndex: state.NextOutputIndex,
		ServerLabel: route.ServerLabel,
		Name:        route.OpenAIName,
		Arguments:   "",
		FinalStatus: "completed",
	}
	state.NextOutputIndex++
	state.MCPCalls[blockIndex] = item

	if err := eventWriter(map[string]any{
		"type":         "response.output_item.added",
		"output_index": item.OutputIndex,
		"item": map[string]any{
			"id":           item.ItemID,
			"type":         "mcp_call",
			"name":         item.Name,
			"server_label": item.ServerLabel,
			"arguments":    "",
			"output":       nil,
			"error":        nil,
			"status":       "in_progress",
		},
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	if err := eventWriter(map[string]any{
		"type":            "response.mcp_call.in_progress",
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	if len(block.Input) > 0 && string(block.Input) != "null" && string(block.Input) != "{}" {
		item.Arguments = strings.TrimSpace(string(block.Input))
		return eventWriter(map[string]any{
			"type":            "response.mcp_call_arguments.delta",
			"item_id":         item.ItemID,
			"output_index":    item.OutputIndex,
			"delta":           item.Arguments,
			"sequence_number": state.nextSequence(),
		})
	}

	return nil
}

func (state *openAIStreamState) finalizeFunctionCall(blockIndex int, eventWriter func(map[string]any) error) error {
	item := state.FunctionCalls[blockIndex]
	if item == nil {
		return nil
	}

	if err := eventWriter(map[string]any{
		"type":            "response.function_call_arguments.done",
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"name":            item.Name,
		"arguments":       item.Arguments,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	outputItem := map[string]any{
		"id":        item.ItemID,
		"type":      "function_call",
		"call_id":   item.CallID,
		"name":      item.Name,
		"arguments": item.Arguments,
	}
	if item.Namespace != "" {
		outputItem["namespace"] = item.Namespace
	}
	state.OutputItems[item.OutputIndex] = outputItem

	err := eventWriter(map[string]any{
		"type":            "response.output_item.done",
		"output_index":    item.OutputIndex,
		"item":            outputItem,
		"sequence_number": state.nextSequence(),
	})
	delete(state.FunctionCalls, blockIndex)
	return err
}

func (state *openAIStreamState) finalizeMCPCall(blockIndex int, eventWriter func(map[string]any) error) error {
	item := state.MCPCalls[blockIndex]
	if item == nil {
		return nil
	}

	if err := eventWriter(map[string]any{
		"type":            "response.mcp_call_arguments.done",
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"arguments":       item.Arguments,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	outputItem := map[string]any{
		"id":           item.ItemID,
		"type":         "mcp_call",
		"name":         item.Name,
		"server_label": item.ServerLabel,
		"arguments":    item.Arguments,
		"output":       nil,
		"error":        nil,
		"status":       item.FinalStatus,
	}
	if item.ApprovalID != "" {
		outputItem["approval_request_id"] = item.ApprovalID
	}
	if item.Error != "" {
		outputItem["error"] = item.Error
	}
	if item.Output != "" {
		outputItem["output"] = item.Output
	}
	state.OutputItems[item.OutputIndex] = outputItem

	if err := eventWriter(map[string]any{
		"type":            "response.output_item.done",
		"output_index":    item.OutputIndex,
		"item":            outputItem,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	eventType := "response.mcp_call.completed"
	if item.FinalStatus == "failed" {
		eventType = "response.mcp_call.failed"
	}
	err := eventWriter(map[string]any{
		"type":            eventType,
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"sequence_number": state.nextSequence(),
	})
	delete(state.MCPCalls, blockIndex)
	return err
}

func (state *openAIStreamState) finalizeToolCall(blockIndex int, eventWriter func(map[string]any) error) error {
	if state.CustomToolCalls[blockIndex] != nil {
		return state.finalizeCustomToolCall(blockIndex, eventWriter)
	}
	if state.MCPCalls[blockIndex] != nil {
		return state.finalizeMCPCall(blockIndex, eventWriter)
	}
	return state.finalizeFunctionCall(blockIndex, eventWriter)
}

func (state *openAIStreamState) finalizeCustomToolCall(blockIndex int, eventWriter func(map[string]any) error) error {
	item := state.CustomToolCalls[blockIndex]
	if item == nil {
		return nil
	}

	if item.Input == "" && item.RawInputJSON != "" {
		if input, err := extractCustomToolInput(item.RawInputJSON); err == nil {
			item.Input = input
		}
	}

	if err := eventWriter(map[string]any{
		"type":            "response.custom_tool_call_input.done",
		"item_id":         item.ItemID,
		"output_index":    item.OutputIndex,
		"input":           item.Input,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	outputItem := map[string]any{
		"id":      item.ItemID,
		"type":    "custom_tool_call",
		"call_id": item.CallID,
		"name":    item.Name,
		"input":   item.Input,
	}
	if item.Namespace != "" {
		outputItem["namespace"] = item.Namespace
	}
	state.OutputItems[item.OutputIndex] = outputItem

	err := eventWriter(map[string]any{
		"type":            "response.output_item.done",
		"output_index":    item.OutputIndex,
		"item":            outputItem,
		"sequence_number": state.nextSequence(),
	})
	delete(state.CustomToolCalls, blockIndex)
	return err
}

func (state *openAIStreamState) buildResponseObject() map[string]any {
	indices := make([]int, 0, len(state.OutputItems))
	for index := range state.OutputItems {
		indices = append(indices, index)
	}
	sort.Ints(indices)

	output := make([]any, 0, len(indices))
	for _, index := range indices {
		output = append(output, state.OutputItems[index])
	}

	completedAt := time.Now().Unix()
	return map[string]any{
		"id":                  state.ResponseID,
		"object":              "response",
		"created_at":          state.CreatedAt,
		"completed_at":        completedAt,
		"status":              "completed",
		"error":               nil,
		"incomplete_details":  nil,
		"model":               state.Model,
		"output":              output,
		"parallel_tool_calls": state.ParallelToolCalls,
		"store":               false,
		"tool_choice":         state.ToolChoice,
		"usage": map[string]any{
			"input_tokens":  state.Usage.InputTokens,
			"output_tokens": state.Usage.OutputTokens,
			"output_tokens_details": map[string]any{
				"reasoning_tokens": 0,
			},
			"total_tokens": state.Usage.InputTokens + state.Usage.OutputTokens,
		},
	}
}

func translateAnthropicMessageToOpenAIResponse(request openAIResponsesRequest, registry openAIToolRegistry, message anthropicMessageData) map[string]any {
	state := newOpenAIStreamState(request, registry)
	state.ResponseID = fmt.Sprintf("resp_%s", sanitizeIdentifier(message.ID))
	state.Model = fallbackString(message.Model, state.Model)
	if message.Usage != nil {
		state.Usage = *message.Usage
	}

	for index, block := range message.Content {
		switch block.Type {
		case "text":
			_ = state.beginTextBlock(index, func(map[string]any) error { return nil })
			part := state.TextBlocks[index]
			part.Text += block.Text
			state.OutputItems[state.CurrentTextGroup.OutputIndex] = nil
			_ = state.finalizeCurrentTextPart(index, func(map[string]any) error { return nil })
		case "tool_use":
			_ = state.beginToolCall(index, providerToolCall{ID: block.ID, Name: block.Name, Input: block.Input}, func(map[string]any) error { return nil })
			_ = state.finalizeToolCall(index, func(map[string]any) error { return nil })
		default:
			_ = state.finalizeCurrentTextGroup(func(map[string]any) error { return nil })
		}
	}

	_ = state.finalizeCurrentTextGroup(func(map[string]any) error { return nil })
	return state.buildResponseObject()
}

func (state *openAIStreamState) finalizeCurrentTextPart(blockIndex int, eventWriter func(map[string]any) error) error {
	part := state.TextBlocks[blockIndex]
	if part == nil || state.CurrentTextGroup == nil {
		return nil
	}

	if err := eventWriter(map[string]any{
		"type":            "response.output_text.done",
		"item_id":         state.CurrentTextGroup.ItemID,
		"output_index":    state.CurrentTextGroup.OutputIndex,
		"content_index":   part.ContentIndex,
		"text":            part.Text,
		"sequence_number": state.nextSequence(),
	}); err != nil {
		return err
	}

	err := eventWriter(map[string]any{
		"type":          "response.content_part.done",
		"item_id":       state.CurrentTextGroup.ItemID,
		"output_index":  state.CurrentTextGroup.OutputIndex,
		"content_index": part.ContentIndex,
		"part": map[string]any{
			"type":        "output_text",
			"text":        part.Text,
			"annotations": []any{},
		},
		"sequence_number": state.nextSequence(),
	})
	delete(state.TextBlocks, blockIndex)
	return err
}

func sanitizeIdentifier(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}

	replacer := strings.NewReplacer("-", "_", ":", "_", "/", "_")
	return replacer.Replace(value)
}

func fallbackString(value, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return fallback
	}
	return value
}
