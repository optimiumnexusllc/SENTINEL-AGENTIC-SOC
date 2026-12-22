package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

const (
	ingestPath         = "/v1/ingest/wazuh"
	defaultMaxAttempts = 5
	defaultBackoff     = 500 * time.Millisecond
	httpClientError    = 400
	httpServerError    = 500
	httpTooManyReqs    = 429
	bodyReadLimit      = 1 << 16
)

// Result est la réponse de l'ingestion pour un événement expédié.
type Result struct {
	Accepted bool   `json:"accepted"`
	Kind     string `json:"kind"`
	ID       string `json:"id"`
	Band     string `json:"band"`
	Replayed bool   `json:"replayed"`
	Attempts int    `json:"-"`
}

// Client expédie des Findings à l'ingestion Vigie. Réutilise la MÊME clé
// d'idempotence à chaque tentative : un rejeu après erreur réseau/5xx est donc
// sûr (aucun doublon). Les 4xx (hors 429) ne sont pas réessayés : ce sont des
// erreurs de requête, pas des aléas transitoires.
type Client struct {
	BaseURL     string
	Token       string
	HTTP        *http.Client
	MaxAttempts int
	Backoff     time.Duration
	// sleep est injectable pour les tests (backoff déterministe).
	sleep func(time.Duration)
}

// NewClient construit un client avec des valeurs par défaut raisonnables.
func NewClient(baseURL, token string) *Client {
	return &Client{
		BaseURL:     baseURL,
		Token:       token,
		HTTP:        &http.Client{Timeout: 10 * time.Second},
		MaxAttempts: defaultMaxAttempts,
		Backoff:     defaultBackoff,
	}
}

func (c *Client) maxAttempts() int {
	if c.MaxAttempts > 0 {
		return c.MaxAttempts
	}
	return defaultMaxAttempts
}

func (c *Client) wait(d time.Duration) {
	if c.sleep != nil {
		c.sleep(d)
		return
	}
	time.Sleep(d)
}

// Ship expédie un Finding, avec rejeu sûr sur erreur transitoire. Renvoie le
// Result de l'ingestion (Replayed=true si la plateforme a reconnu une
// redélivrance) ou une erreur après épuisement des tentatives.
func (c *Client) Ship(ctx context.Context, f Finding) (Result, error) {
	payload, err := json.Marshal(BuildAlert(f))
	if err != nil {
		return Result{}, fmt.Errorf("sérialisation de l'alerte : %w", err)
	}
	key := IdempotencyKey(f)

	var lastErr error
	for attempt := 1; attempt <= c.maxAttempts(); attempt++ {
		res, retry, err := c.attempt(ctx, payload, key)
		if err == nil {
			res.Attempts = attempt
			return res, nil
		}
		lastErr = err
		if !retry {
			return Result{}, err
		}
		if attempt < c.maxAttempts() {
			c.wait(c.Backoff * time.Duration(attempt))
		}
	}
	return Result{}, fmt.Errorf("échec après %d tentatives : %w", c.maxAttempts(), lastErr)
}

// attempt effectue une tentative. retry indique si l'erreur est transitoire.
func (c *Client) attempt(ctx context.Context, payload []byte, key string) (Result, bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+ingestPath, bytes.NewReader(payload))
	if err != nil {
		return Result{}, false, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("Idempotency-Key", key) // même clé à chaque tentative

	resp, err := c.HTTP.Do(req)
	if err != nil {
		return Result{}, true, err // réseau : transitoire
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, bodyReadLimit))

	if resp.StatusCode >= httpServerError || resp.StatusCode == httpTooManyReqs {
		return Result{}, true, fmt.Errorf("ingestion a répondu %d", resp.StatusCode) // transitoire
	}
	if resp.StatusCode >= httpClientError {
		return Result{}, false, fmt.Errorf("ingestion a refusé la requête (%d)", resp.StatusCode) // définitif
	}
	var out Result
	if err := json.Unmarshal(body, &out); err != nil {
		return Result{}, false, fmt.Errorf("réponse d'ingestion illisible : %w", err)
	}
	return out, false, nil
}
