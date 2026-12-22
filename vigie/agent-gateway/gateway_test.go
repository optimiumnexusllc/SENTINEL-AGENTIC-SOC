package gateway

import (
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func certWithCN(cn string) *x509.Certificate {
	return &x509.Certificate{Subject: pkix.Name{CommonName: cn}}
}

func withPeerCert(r *http.Request, cn string) *http.Request {
	r.TLS = &tls.ConnectionState{PeerCertificates: []*x509.Certificate{certWithCN(cn)}}
	return r
}

func TestAgentIDFromCert(t *testing.T) {
	id, err := AgentIDFromCert(certWithCN("host-12"))
	if err != nil || id != "host-12" {
		t.Fatalf("CN valide attendu, got %q err %v", id, err)
	}
	if _, err := AgentIDFromCert(certWithCN("")); err == nil {
		t.Error("CN vide doit être rejeté")
	}
	if _, err := AgentIDFromCert(certWithCN("a b\nc")); err == nil {
		t.Error("CN avec espace/saut de ligne doit être rejeté")
	}
}

func TestHandlerForcesCertIdentityAndForwards(t *testing.T) {
	var gotBody map[string]any
	var gotAuth, gotIdem string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotIdem = r.Header.Get("Idempotency-Key")
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"accepted":true,"kind":"incident","id":"i1","replayed":false}`))
	}))
	defer upstream.Close()

	h := NewHandler(upstream.URL, "jeton-ingest")
	// l'agent n'indique PAS d'id ; le certificat (CN) fait foi
	req := withPeerCert(httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"rule":{"id":"5","level":12}}`)), "host-12")
	req.Header.Set("Idempotency-Key", "evt-7")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("statut %d", rec.Code)
	}
	agent := gotBody["agent"].(map[string]any)
	if agent["id"] != "host-12" {
		t.Errorf("agent.id doit venir du certificat, got %v", agent["id"])
	}
	if gotAuth != "Bearer jeton-ingest" {
		t.Errorf("jeton ingest non transmis: %q", gotAuth)
	}
	if gotIdem != "evt-7" {
		t.Errorf("clé d'idempotence non transmise: %q", gotIdem)
	}
}

func TestHandlerRejectsSpoofedAgentID(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Error("l'ingestion ne doit PAS être appelée en cas d'usurpation")
		w.WriteHeader(http.StatusCreated)
	}))
	defer upstream.Close()

	h := NewHandler(upstream.URL, "t")
	req := withPeerCert(httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"agent":{"id":"victime"}}`)), "attaquant")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("usurpation attendue rejetée (403), got %d", rec.Code)
	}
}

func TestHandlerRejectsMissingClientCert(t *testing.T) {
	h := NewHandler("http://unused", "t")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`)))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("sans certificat client -> 401 attendu, got %d", rec.Code)
	}
}

func TestHandlerPropagatesUpstreamStatus(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNotFound) // agent inconnu côté API
		_, _ = w.Write([]byte(`{"title":"agent inconnu"}`))
	}))
	defer upstream.Close()
	h := NewHandler(upstream.URL, "t")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, withPeerCert(httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`)), "host-9"))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("le statut amont doit être propagé, got %d", rec.Code)
	}
	body, _ := io.ReadAll(rec.Body)
	if !strings.Contains(string(body), "agent inconnu") {
		t.Errorf("corps amont non propagé: %s", body)
	}
}
