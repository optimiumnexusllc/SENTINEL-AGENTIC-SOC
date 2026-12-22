// Package gateway est l'ingress mTLS des agents Vigie. Il authentifie chaque
// agent par son certificat client (mTLS), en dérive une identité AUTORITATIVE
// (un agent ne peut donc jamais se faire passer pour un autre), puis relaie le
// signal à l'ingestion de l'API avec un jeton de rôle `ingest`. La clé
// d'idempotence posée par l'agent est transmise telle quelle.
package gateway

import (
	"bytes"
	"context"
	"crypto/x509"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"time"
)

const (
	ingestPath    = "/v1/ingest/wazuh"
	bodyReadLimit = 1 << 20
	idemHeader    = "Idempotency-Key"
)

// agentIDPattern borne l'identité extraite du certificat (évite toute injection
// d'en-tête ou de valeur exotique en aval). Accepte "host-12", "agent.prod:3" ;
// rejette "" et une valeur avec espace ou saut de ligne.
var agentIDPattern = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,128}$`)

// AgentIDFromCert extrait l'identité d'agent du certificat client vérifié : le
// Common Name. Rejette une valeur vide ou hors motif.
func AgentIDFromCert(cert *x509.Certificate) (string, error) {
	cn := cert.Subject.CommonName
	if !agentIDPattern.MatchString(cn) {
		return "", fmt.Errorf("CommonName d'agent invalide")
	}
	return cn, nil
}

// Handler relaie un POST d'agent vers l'ingestion. L'identité du certificat fait
// FOI : l'`agent.id` du corps est forcé à l'identité du certificat ; un corps
// qui revendique un autre agent_id est rejeté (signal d'usurpation).
type Handler struct {
	Upstream string
	Token    string
	HTTP     *http.Client
}

// NewHandler construit un relais avec un client HTTP par défaut.
func NewHandler(upstream, token string) *Handler {
	return &Handler{Upstream: upstream, Token: token, HTTP: &http.Client{Timeout: 10 * time.Second}}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "méthode non autorisée", http.StatusMethodNotAllowed)
		return
	}
	if r.TLS == nil || len(r.TLS.PeerCertificates) == 0 {
		http.Error(w, "certificat client requis (mTLS)", http.StatusUnauthorized)
		return
	}
	agentID, err := AgentIDFromCert(r.TLS.PeerCertificates[0])
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	raw, err := io.ReadAll(io.LimitReader(r.Body, bodyReadLimit))
	if err != nil {
		http.Error(w, "corps illisible", http.StatusBadRequest)
		return
	}
	body, err := enforceAgentIdentity(raw, agentID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}

	status, upstreamBody, err := h.forward(r.Context(), body, r.Header.Get(idemHeader))
	if err != nil {
		http.Error(w, "ingestion injoignable", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write(upstreamBody)
}

// enforceAgentIdentity impose agent.id = identité du certificat. Préserve le
// reste du corps (rule, data…). Rejette un agent_id de corps non vide divergent.
func enforceAgentIdentity(raw []byte, agentID string) ([]byte, error) {
	var payload map[string]any
	if len(raw) == 0 {
		payload = map[string]any{}
	} else if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, fmt.Errorf("JSON invalide")
	}
	agent, _ := payload["agent"].(map[string]any)
	if agent == nil {
		agent = map[string]any{}
	}
	if claimed, ok := agent["id"].(string); ok && claimed != "" && claimed != agentID {
		return nil, fmt.Errorf("agent_id du corps (%q) ne correspond pas au certificat", claimed)
	}
	agent["id"] = agentID // identité autoritative du certificat
	payload["agent"] = agent
	return json.Marshal(payload)
}

func (h *Handler) forward(ctx context.Context, body []byte, idemKey string) (int, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, h.Upstream+ingestPath, bytes.NewReader(body))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+h.Token)
	if idemKey != "" {
		req.Header.Set(idemHeader, idemKey) // transmise telle quelle
	}
	resp, err := h.HTTP.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(io.LimitReader(resp.Body, bodyReadLimit))
	return resp.StatusCode, out, nil
}
