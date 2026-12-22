package agent

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func testFinding() Finding {
	return Finding{AgentID: "a1", RuleID: "100", Level: 10, Description: "cve", Groups: []string{"vulnerability-detector"}, CVE: "CVE-2026-1", CVSS: 9.1, Fingerprint: "evt-1"}
}

func newTestClient(t *testing.T, url string) *Client {
	t.Helper()
	c := NewClient(url, "jeton")
	c.Backoff = 0
	c.sleep = func(time.Duration) {} // pas d'attente réelle en test
	return c
}

func TestShipSucceedsAndSendsIdempotencyKey(t *testing.T) {
	var gotKey, gotAuth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotKey = r.Header.Get("Idempotency-Key")
		gotAuth = r.Header.Get("Authorization")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"accepted":true,"kind":"vulnerability","id":"v1","band":"P1","replayed":false}`))
	}))
	defer srv.Close()

	res, err := newTestClient(t, srv.URL).Ship(context.Background(), testFinding())
	if err != nil {
		t.Fatalf("Ship: %v", err)
	}
	if !res.Accepted || res.ID != "v1" || res.Replayed {
		t.Errorf("résultat inattendu: %+v", res)
	}
	if gotKey != IdempotencyKey(testFinding()) {
		t.Errorf("clé d'idempotence non transmise: %q", gotKey)
	}
	if gotAuth != "Bearer jeton" {
		t.Errorf("jeton non transmis: %q", gotAuth)
	}
}

func TestShipRetriesOn5xxWithSameKey(t *testing.T) {
	var mu sync.Mutex
	var keys []string
	var calls int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		calls++
		keys = append(keys, r.Header.Get("Idempotency-Key"))
		n := calls
		mu.Unlock()
		if n < 3 {
			w.WriteHeader(http.StatusBadGateway) // 502 transitoire
			return
		}
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"accepted":true,"kind":"vulnerability","id":"v1","replayed":true}`))
	}))
	defer srv.Close()

	res, err := newTestClient(t, srv.URL).Ship(context.Background(), testFinding())
	if err != nil {
		t.Fatalf("Ship: %v", err)
	}
	if res.Attempts != 3 {
		t.Errorf("attendu 3 tentatives, obtenu %d", res.Attempts)
	}
	if !res.Replayed {
		t.Error("la plateforme a reconnu un rejeu, Replayed doit être vrai")
	}
	for _, k := range keys {
		if k != keys[0] {
			t.Errorf("la clé doit être identique à chaque tentative: %v", keys)
		}
	}
}

func TestShipDoesNotRetryOn4xx(t *testing.T) {
	var calls int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(http.StatusForbidden) // 403 définitif
	}))
	defer srv.Close()

	_, err := newTestClient(t, srv.URL).Ship(context.Background(), testFinding())
	if err == nil {
		t.Fatal("un 403 doit remonter une erreur")
	}
	if calls != 1 {
		t.Errorf("un 4xx ne doit pas être réessayé, appels=%d", calls)
	}
}

func TestShipGivesUpAfterMaxAttempts(t *testing.T) {
	var calls int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(http.StatusServiceUnavailable) // 503 toujours
	}))
	defer srv.Close()

	c := newTestClient(t, srv.URL)
	c.MaxAttempts = 4
	_, err := c.Ship(context.Background(), testFinding())
	if err == nil {
		t.Fatal("échec persistant doit remonter une erreur")
	}
	if calls != 4 {
		t.Errorf("attendu 4 tentatives, obtenu %d", calls)
	}
}
