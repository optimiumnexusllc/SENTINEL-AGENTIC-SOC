// Commande vigie-agent : expédie un signal hôte à l'ingestion Vigie avec rejeu
// idempotent. Configuration par variables d'environnement (secrets hors ligne
// de commande). Point de départ de l'agent compagnon ; la collecte périodique
// (découverte réseau, 3 passes) viendra enrichir ce socle sans le réécrire.
package main

import (
	"context"
	"log"
	"os"
	"strconv"
	"time"

	agent "github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func atoi(s string, def int) int {
	if n, err := strconv.Atoi(s); err == nil {
		return n
	}
	return def
}

func main() {
	base := env("VIGIE_GATEWAY_URL", "")
	token := os.Getenv("VIGIE_AGENT_TOKEN")
	agentID := env("VIGIE_AGENT_ID", "")
	if base == "" || token == "" || agentID == "" {
		log.Fatal("VIGIE_GATEWAY_URL, VIGIE_AGENT_TOKEN et VIGIE_AGENT_ID sont requis")
	}

	finding := agent.Finding{
		AgentID:     agentID,
		RuleID:      env("VIGIE_RULE_ID", "0"),
		Level:       atoi(os.Getenv("VIGIE_RULE_LEVEL"), 5),
		Description: env("VIGIE_RULE_DESC", "signal agent"),
		CVE:         os.Getenv("VIGIE_CVE"),
		Fingerprint: os.Getenv("VIGIE_EVENT_FINGERPRINT"),
	}

	client := agent.NewClient(base, token)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	res, err := client.Ship(ctx, finding)
	if err != nil {
		log.Fatalf("expédition échouée : %v", err)
	}
	log.Printf("accepté kind=%s id=%s replayed=%t tentatives=%d", res.Kind, res.ID, res.Replayed, res.Attempts)
}
