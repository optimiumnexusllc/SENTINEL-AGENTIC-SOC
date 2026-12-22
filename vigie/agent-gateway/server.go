package gateway

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"net/http"
	"os"
	"time"
)

const (
	readHeaderTimeout = 5 * time.Second
	readTimeout       = 15 * time.Second
	writeTimeout      = 15 * time.Second
	minTLSVersion     = tls.VersionTLS12
)

// ClientCAPool construit le pool d'AC de confiance pour la vérification des
// certificats clients d'agents, depuis un PEM.
func ClientCAPool(pemBytes []byte) (*x509.CertPool, error) {
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(pemBytes) {
		return nil, fmt.Errorf("aucune AC valide dans le PEM fourni")
	}
	return pool, nil
}

// TLSConfig impose le mTLS : tout client doit présenter un certificat signé par
// une AC du pool (RequireAndVerifyClientCert). TLS 1.2 minimum.
func TLSConfig(clientCAs *x509.CertPool) *tls.Config {
	return &tls.Config{
		MinVersion: minTLSVersion,
		ClientAuth: tls.RequireAndVerifyClientCert,
		ClientCAs:  clientCAs,
	}
}

// NewServer assemble un serveur HTTPS mTLS qui relaie vers l'ingestion.
func NewServer(addr, upstream, token string, clientCAs *x509.CertPool) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           NewHandler(upstream, token),
		TLSConfig:         TLSConfig(clientCAs),
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
	}
}

// LoadClientCAPoolFromFile charge le pool d'AC clients depuis un fichier PEM.
func LoadClientCAPoolFromFile(path string) (*x509.CertPool, error) {
	pem, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return ClientCAPool(pem)
}
