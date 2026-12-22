// Package agent est l'agent compagnon Vigie : il collecte des signaux hôte et
// les expédie à l'ingestion (/v1/ingest/wazuh) avec une clé d'idempotence par
// événement, de sorte qu'un rejeu (retransmission, redémarrage) ne crée jamais
// de doublon côté plateforme (l'ingestion est exactement-une-fois en effet).
package agent

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
)

// Finding est un signal détecté par l'agent, prêt à être mappé vers une alerte
// au format attendu par l'ingestion. Fingerprint identifie l'événement de façon
// STABLE (même détection -> même empreinte), ce qui rend la clé d'idempotence
// reproductible même après un redémarrage de l'agent.
type Finding struct {
	AgentID     string
	RuleID      string
	Level       int
	Description string
	Groups      []string
	CVE         string
	CVSS        float64
	Fingerprint string
}

// WazuhAlert est la charge JSON consommée par l'adaptateur d'ingestion.
type WazuhAlert struct {
	Agent *alertAgent `json:"agent,omitempty"`
	Rule  *alertRule  `json:"rule,omitempty"`
	Data  *alertData  `json:"data,omitempty"`
}

type alertAgent struct {
	ID string `json:"id"`
}

type alertRule struct {
	ID          string   `json:"id"`
	Level       int      `json:"level"`
	Description string   `json:"description"`
	Groups      []string `json:"groups,omitempty"`
}

type alertData struct {
	Vulnerability *alertVuln `json:"vulnerability,omitempty"`
}

type alertVuln struct {
	CVE  string  `json:"cve,omitempty"`
	CVSS float64 `json:"cvss3_score,omitempty"`
}

// BuildAlert mappe un Finding vers la charge d'ingestion. Le bloc vulnérabilité
// n'est présent que si une CVE est renseignée (sinon l'ingestion classe le
// constat en incident).
func BuildAlert(f Finding) WazuhAlert {
	alert := WazuhAlert{
		Agent: &alertAgent{ID: f.AgentID},
		Rule:  &alertRule{ID: f.RuleID, Level: f.Level, Description: f.Description, Groups: f.Groups},
	}
	if f.CVE != "" {
		alert.Data = &alertData{Vulnerability: &alertVuln{CVE: f.CVE, CVSS: f.CVSS}}
	}
	return alert
}

// IdempotencyKey dérive la clé d'idempotence d'un événement : hachage stable de
// (agent, empreinte). Identique pour toutes les retransmissions du même
// événement, distincte pour une détection réellement nouvelle. Si aucune
// empreinte n'est fournie, on retombe sur les champs structurants du constat.
func IdempotencyKey(f Finding) string {
	fp := f.Fingerprint
	if fp == "" {
		fp = strings.Join([]string{f.RuleID, f.CVE, f.Description}, "\x00")
	}
	sum := sha256.Sum256([]byte(f.AgentID + "\x00" + fp))
	return "agent:" + hex.EncodeToString(sum[:])
}
