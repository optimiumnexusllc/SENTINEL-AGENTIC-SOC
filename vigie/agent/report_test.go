package agent

import (
	"encoding/json"
	"testing"
)

func TestBuildAlertVulnerability(t *testing.T) {
	f := Finding{AgentID: "a1", RuleID: "100", Level: 10, Description: "cve", Groups: []string{"vulnerability-detector"}, CVE: "CVE-2026-1", CVSS: 9.1}
	b, err := json.Marshal(BuildAlert(f))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var got map[string]any
	if err := json.Unmarshal(b, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if got["agent"].(map[string]any)["id"] != "a1" {
		t.Errorf("agent.id manquant: %v", got["agent"])
	}
	vuln := got["data"].(map[string]any)["vulnerability"].(map[string]any)
	if vuln["cve"] != "CVE-2026-1" || vuln["cvss3_score"].(float64) != 9.1 {
		t.Errorf("bloc vulnérabilité incorrect: %v", vuln)
	}
}

func TestBuildAlertIncidentHasNoVulnBlock(t *testing.T) {
	f := Finding{AgentID: "a1", RuleID: "200", Level: 12, Description: "ransomware", Groups: []string{"ransomware"}}
	b, _ := json.Marshal(BuildAlert(f))
	var got map[string]any
	_ = json.Unmarshal(b, &got)
	if _, present := got["data"]; present {
		t.Errorf("un incident ne doit pas porter de bloc data/vulnerability: %v", got["data"])
	}
}

func TestIdempotencyKeyStableAndDistinct(t *testing.T) {
	a := Finding{AgentID: "a1", Fingerprint: "evt-1"}
	again := Finding{AgentID: "a1", Fingerprint: "evt-1"}
	other := Finding{AgentID: "a1", Fingerprint: "evt-2"}
	otherAgent := Finding{AgentID: "a2", Fingerprint: "evt-1"}

	if IdempotencyKey(a) != IdempotencyKey(again) {
		t.Error("la clé doit être stable pour le même événement")
	}
	if IdempotencyKey(a) == IdempotencyKey(other) {
		t.Error("deux événements distincts doivent avoir des clés distinctes")
	}
	if IdempotencyKey(a) == IdempotencyKey(otherAgent) {
		t.Error("l'agent doit entrer dans la clé")
	}
}

func TestIdempotencyKeyFallsBackToContent(t *testing.T) {
	// Sans empreinte, la clé reste déterministe (dérivée des champs structurants).
	f := Finding{AgentID: "a1", RuleID: "100", CVE: "CVE-2026-1", Description: "x"}
	if IdempotencyKey(f) != IdempotencyKey(f) {
		t.Error("clé non déterministe sans empreinte")
	}
	if IdempotencyKey(f) == IdempotencyKey(Finding{AgentID: "a1", RuleID: "101", CVE: "CVE-2026-1", Description: "x"}) {
		t.Error("une règle différente doit changer la clé de repli")
	}
}
