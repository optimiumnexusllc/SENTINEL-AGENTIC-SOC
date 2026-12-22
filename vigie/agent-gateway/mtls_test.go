package gateway

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/json"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type certKey struct {
	cert    *x509.Certificate
	der     []byte
	privKey *ecdsa.PrivateKey
}

func mintCA(t *testing.T) certKey {
	t.Helper()
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tmpl := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "Vigie Test CA"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		IsCA:                  true,
		KeyUsage:              x509.KeyUsageCertSign,
		BasicConstraintsValid: true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatalf("CA: %v", err)
	}
	cert, _ := x509.ParseCertificate(der)
	return certKey{cert: cert, der: der, privKey: key}
}

func mintLeaf(t *testing.T, ca certKey, cn string, server bool) tls.Certificate {
	t.Helper()
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(time.Now().UnixNano()),
		Subject:      pkix.Name{CommonName: cn},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		KeyUsage:     x509.KeyUsageDigitalSignature,
	}
	if server {
		tmpl.ExtKeyUsage = []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}
		tmpl.IPAddresses = []net.IP{net.IPv4(127, 0, 0, 1), net.IPv6loopback}
	} else {
		tmpl.ExtKeyUsage = []x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, ca.cert, &key.PublicKey, ca.privKey)
	if err != nil {
		t.Fatalf("leaf: %v", err)
	}
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key, Leaf: mustParse(der)}
}

func mustParse(der []byte) *x509.Certificate {
	c, _ := x509.ParseCertificate(der)
	return c
}

// Bout en bout : un vrai handshake mTLS. Seul un client au certificat signé par
// l'AC de confiance est accepté, et l'identité relayée vient de son CN.
func TestEndToEndMutualTLS(t *testing.T) {
	ca := mintCA(t)
	caPool := x509.NewCertPool()
	caPool.AddCert(ca.cert)

	var relayedAgentID string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		if a, ok := body["agent"].(map[string]any); ok {
			relayedAgentID, _ = a["id"].(string)
		}
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"accepted":true}`))
	}))
	defer upstream.Close()

	ts := httptest.NewUnstartedServer(NewHandler(upstream.URL, "jeton"))
	ts.TLS = TLSConfig(caPool)
	ts.TLS.Certificates = []tls.Certificate{mintLeaf(t, ca, "127.0.0.1", true)}
	ts.StartTLS()
	defer ts.Close()

	// Client légitime (CN = agent-prod-3), signé par l'AC.
	clientCert := mintLeaf(t, ca, "agent-prod-3", false)
	client := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{
		RootCAs:      caPool,
		Certificates: []tls.Certificate{clientCert},
	}}}
	resp, err := client.Post(ts.URL+"/", "application/json", strings.NewReader(`{"rule":{"id":"5","level":12}}`))
	if err != nil {
		t.Fatalf("requête mTLS légitime échouée: %v", err)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("statut %d", resp.StatusCode)
	}
	if relayedAgentID != "agent-prod-3" {
		t.Errorf("identité relayée = CN du certificat attendue, got %q", relayedAgentID)
	}

	// Client SANS certificat : le handshake mTLS doit échouer.
	noCert := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{RootCAs: caPool}}}
	if _, err := noCert.Post(ts.URL+"/", "application/json", strings.NewReader(`{}`)); err == nil {
		t.Error("un client sans certificat doit être refusé au handshake")
	}
}
