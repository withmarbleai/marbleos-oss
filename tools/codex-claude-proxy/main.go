package main

import (
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"time"
)

const (
	defaultAnthropicVersion = "2023-06-01"
	defaultClaudeModel      = "claude-sonnet-4-6"
	defaultListenAddr       = "127.0.0.1:0"
	defaultUpstreamBaseURL  = "https://api.anthropic.com"
	defaultMaxTokens        = 32000
)

type proxyConfig struct {
	AnthropicVersion   string
	DefaultMaxTokens   int
	DefaultModel       string
	ListenAddr         string
	ModelCatalog       []string
	UpstreamBaseURL    string
	Verbose            bool
}

func main() {
	cfg := proxyConfig{}
	flag.StringVar(&cfg.ListenAddr, "listen", envOrDefault("CODEX_CLAUDE_PROXY_LISTEN", defaultListenAddr), "listen address")
	flag.StringVar(&cfg.UpstreamBaseURL, "upstream-base-url", envOrDefault("CODEX_CLAUDE_PROXY_UPSTREAM_BASE_URL", defaultUpstreamBaseURL), "Anthropic API base URL")
	flag.StringVar(&cfg.AnthropicVersion, "anthropic-version", envOrDefault("CODEX_CLAUDE_PROXY_ANTHROPIC_VERSION", defaultAnthropicVersion), "Anthropic API version header")
	flag.StringVar(&cfg.DefaultModel, "default-model", envOrDefault("CODEX_CLAUDE_PROXY_MODEL", defaultClaudeModel), "default Claude model")
	flag.IntVar(&cfg.DefaultMaxTokens, "max-tokens", envOrDefaultInt("CODEX_CLAUDE_PROXY_MAX_TOKENS", defaultMaxTokens), "default max tokens to request from Anthropic")
	flag.BoolVar(&cfg.Verbose, "verbose", envOrDefault("CODEX_CLAUDE_PROXY_VERBOSE", "") == "1", "enable verbose request logging")
	flag.Parse()

	cfg.ModelCatalog = parseModelCatalog(envOrDefault("CODEX_CLAUDE_PROXY_MODELS", cfg.DefaultModel))

	logger := log.New(os.Stderr, "[codex-claude-proxy] ", log.LstdFlags|log.Lmicroseconds)
	server := newProxyServer(cfg, logger, &http.Client{
		Timeout: 10 * time.Minute,
	})

	listener, err := net.Listen("tcp", cfg.ListenAddr)
	if err != nil {
		logger.Fatalf("listen failed: %v", err)
	}

	url := fmt.Sprintf("http://%s", listener.Addr().String())
	fmt.Printf("listening_url=%s\n", url)

	httpServer := &http.Server{
		Handler:           server.routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	if err := httpServer.Serve(listener); err != nil && err != http.ErrServerClosed {
		logger.Fatalf("serve failed: %v", err)
	}
}

func envOrDefault(key, fallback string) string {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	return value
}

func envOrDefaultInt(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}

	var parsed int
	if _, err := fmt.Sscanf(value, "%d", &parsed); err != nil || parsed <= 0 {
		return fallback
	}

	return parsed
}

func parseModelCatalog(raw string) []string {
	parts := strings.Split(raw, ",")
	models := make([]string, 0, len(parts))
	seen := map[string]struct{}{}

	for _, part := range parts {
		model := strings.TrimSpace(part)
		if model == "" {
			continue
		}
		if _, ok := seen[model]; ok {
			continue
		}
		seen[model] = struct{}{}
		models = append(models, model)
	}

	if len(models) == 0 {
		return []string{defaultClaudeModel}
	}

	return models
}
