// Commande vigie-discover : découverte réseau en 3 passes, puis expédition
// idempotente des actifs CONFIRMÉS à l'ingestion. La redécouverte d'un même
// actif ne crée pas de doublon (empreinte stable -> clé d'idempotence).
package main

import (
	"context"
	"log"
	"net"
	"os"
	"strconv"
	"strings"
	"time"

	agent "github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent"
	"github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent/discovery"
)

// parseTargets lit "host:port,host:port,…" en cibles. Ignore une entrée invalide.
func parseTargets(spec string) []discovery.Target {
	var out []discovery.Target
	for _, item := range strings.Split(spec, ",") {
		item = strings.TrimSpace(item)
		if item == "" {
			continue
		}
		host, portStr, err := net.SplitHostPort(item)
		if err != nil {
			continue
		}
		port, err := strconv.Atoi(portStr)
		if err != nil {
			continue
		}
		out = append(out, discovery.Target{Host: host, Port: port})
	}
	return out
}

func main() {
	base := os.Getenv("VIGIE_GATEWAY_URL")
	token := os.Getenv("VIGIE_AGENT_TOKEN")
	agentID := os.Getenv("VIGIE_AGENT_ID")
	targets := parseTargets(os.Getenv("VIGIE_DISCOVERY_TARGETS"))
	if base == "" || token == "" || agentID == "" || len(targets) == 0 {
		log.Fatal("VIGIE_GATEWAY_URL, VIGIE_AGENT_TOKEN, VIGIE_AGENT_ID et VIGIE_DISCOVERY_TARGETS sont requis")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	found := discovery.New(discovery.NewTCPProber()).Run(ctx, targets)
	confirmed := discovery.Confirmed(found)
	log.Printf("découverte 3 passes : %d cible(s) vue(s), %d confirmée(s)", len(found), len(confirmed))

	client := agent.NewClient(base, token)
	for _, d := range confirmed {
		res, err := client.Ship(ctx, discovery.ToFinding(agentID, d))
		if err != nil {
			log.Printf("expédition %s échouée : %v", d.Fingerprint, err)
			continue
		}
		log.Printf("actif %s:%d -> id=%s replayed=%t", d.Target.Host, d.Target.Port, res.ID, res.Replayed)
	}
}
