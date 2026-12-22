// Commande vigie-agent-gateway : ingress mTLS des agents, relayant vers
// l'ingestion. Configuration par variables d'environnement (secrets hors argv).
package main

import (
	"log"
	"os"

	gateway "github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent-gateway"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	addr := env("GATEWAY_ADDR", ":8443")
	upstream := os.Getenv("VIGIE_API_URL")
	token := os.Getenv("VIGIE_INGEST_TOKEN")
	caPath := os.Getenv("AGENT_CLIENT_CA")
	certPath := os.Getenv("GATEWAY_TLS_CERT")
	keyPath := os.Getenv("GATEWAY_TLS_KEY")
	if upstream == "" || token == "" || caPath == "" || certPath == "" || keyPath == "" {
		log.Fatal("VIGIE_API_URL, VIGIE_INGEST_TOKEN, AGENT_CLIENT_CA, GATEWAY_TLS_CERT et GATEWAY_TLS_KEY sont requis")
	}

	pool, err := gateway.LoadClientCAPoolFromFile(caPath)
	if err != nil {
		log.Fatalf("pool d'AC clients : %v", err)
	}
	srv := gateway.NewServer(addr, upstream, token, pool)
	log.Printf("agent-gateway mTLS en écoute sur %s -> %s", addr, upstream)
	if err := srv.ListenAndServeTLS(certPath, keyPath); err != nil {
		log.Fatalf("serveur arrêté : %v", err)
	}
}
