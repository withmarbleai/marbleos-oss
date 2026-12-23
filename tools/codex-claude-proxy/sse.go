package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
)

func writeSSEEvent(writer io.Writer, payload map[string]any) error {
	eventType, _ := payload["type"].(string)
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	if _, err := fmt.Fprintf(writer, "event: %s\n", eventType); err != nil {
		return err
	}
	if _, err := fmt.Fprintf(writer, "data: %s\n\n", data); err != nil {
		return err
	}
	return nil
}

func writeSSEDone(writer io.Writer) error {
	_, err := io.WriteString(writer, "data: [DONE]\n\n")
	return err
}

func streamAnthropicSSE(response *http.Response, handle func(anthropicResponseEnvelope) error) error {
	return readSSE(response.Body, func(eventName string, data []byte) error {
		var envelope anthropicResponseEnvelope
		if err := json.Unmarshal(data, &envelope); err != nil {
			return fmt.Errorf("decode SSE event %q: %w", eventName, err)
		}
		if envelope.Type == "" {
			envelope.Type = eventName
		}
		return handle(envelope)
	})
}

func readSSE(body io.Reader, handle func(string, []byte) error) error {
	reader := bufio.NewScanner(body)
	reader.Buffer(make([]byte, 4096), 8<<20)
	var eventName string
	var dataLines []string
	size := 0
	flush := func() error {
		if len(dataLines) == 0 {
			return nil
		}
		payload := strings.Join(dataLines, "\n")
		dataLines = nil
		size = 0
		if strings.TrimSpace(payload) == "" {
			return nil
		}
		return handle(eventName, []byte(payload))
	}
	for reader.Scan() {
		line := reader.Text()
		if line == "" {
			if err := flush(); err != nil {
				return err
			}
			eventName = ""
		} else if strings.HasPrefix(line, "event:") {
			eventName = strings.TrimPrefix(strings.TrimPrefix(line, "event:"), " ")
		} else if strings.HasPrefix(line, "data:") {
			data := strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " ")
			size += len(data) + 1
			if size > 8<<20 {
				return fmt.Errorf("SSE event exceeds 8 MiB")
			}
			dataLines = append(dataLines, data)
		}
	}
	if err := reader.Err(); err != nil {
		return err
	}
	return flush()
}
