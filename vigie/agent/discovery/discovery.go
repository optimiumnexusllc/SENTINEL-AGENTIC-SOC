// Package discovery réalise la découverte réseau de l'agent compagnon en
// PLUSIEURS PASSES : un hôte/service n'est « confirmé » que s'il est joignable
// sur un nombre suffisant de passes, ce qui écarte les faux positifs d'un aléa
// réseau. Chaque découverte confirmée produit un Finding à empreinte STABLE, de
// sorte que la redécouverte d'un même actif ne crée pas de doublon côté
// plateforme (expédition idempotente).
package discovery

import (
	"context"
	"fmt"
	"sort"

	agent "github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent"
)

const (
	// DefaultPasses est le nombre de passes du critère de sortie « Découverte 3 passes ».
	DefaultPasses = 3
	// DefaultThreshold : joignable sur au moins 2 des 3 passes => confirmé
	// (tolère une perte transitoire sans retenir un service instable).
	DefaultThreshold   = 2
	discoveryRuleID    = "vigie-asset-discovery"
	discoveryRuleLevel = 3
)

// Target est un couple hôte/port à sonder.
type Target struct {
	Host string
	Port int
}

// Prober indique si une cible est joignable. Injectable (tests déterministes,
// TCP en production).
type Prober interface {
	Probe(ctx context.Context, t Target) bool
}

// Discovery est le résultat multi-passes pour une cible.
type Discovery struct {
	Target      Target
	Seen        int
	Passes      int
	Confirmed   bool
	Fingerprint string
}

// Discoverer exécute la découverte multi-passes.
type Discoverer struct {
	Prober    Prober
	Passes    int
	Threshold int
}

// New construit un Discoverer avec les valeurs du critère de sortie (3 passes,
// seuil 2). Un seuil hors bornes est ramené dans [1, Passes].
func New(p Prober) *Discoverer {
	return &Discoverer{Prober: p, Passes: DefaultPasses, Threshold: DefaultThreshold}
}

func (d *Discoverer) passes() int {
	if d.Passes > 0 {
		return d.Passes
	}
	return DefaultPasses
}

func (d *Discoverer) threshold() int {
	t := d.Threshold
	if t < 1 {
		t = 1
	}
	if t > d.passes() {
		t = d.passes()
	}
	return t
}

// Fingerprint d'une cible : stable (même cible -> même empreinte), base de la
// clé d'idempotence d'expédition.
func Fingerprint(t Target) string {
	return fmt.Sprintf("disc:%s:%d", t.Host, t.Port)
}

// Run sonde chaque cible sur N passes et renvoie un résultat par cible, trié de
// façon déterministe (host puis port). L'ordre des passes n'influe pas sur le
// compte.
func (d *Discoverer) Run(ctx context.Context, targets []Target) []Discovery {
	passes := d.passes()
	threshold := d.threshold()
	seen := make(map[Target]int, len(targets))
	for pass := 0; pass < passes; pass++ {
		for _, t := range targets {
			if d.Prober.Probe(ctx, t) {
				seen[t]++
			}
		}
	}
	out := make([]Discovery, 0, len(seen))
	for t, n := range seen {
		out = append(out, Discovery{
			Target:      t,
			Seen:        n,
			Passes:      passes,
			Confirmed:   n >= threshold,
			Fingerprint: Fingerprint(t),
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Target.Host != out[j].Target.Host {
			return out[i].Target.Host < out[j].Target.Host
		}
		return out[i].Target.Port < out[j].Target.Port
	})
	return out
}

// Confirmed filtre les découvertes confirmées (prêtes à expédier).
func Confirmed(ds []Discovery) []Discovery {
	out := make([]Discovery, 0, len(ds))
	for _, d := range ds {
		if d.Confirmed {
			out = append(out, d)
		}
	}
	return out
}

// ToFinding mappe une découverte confirmée vers un Finding d'agent, à empreinte
// STABLE : l'expédition idempotente dédoublonne la redécouverte d'un même actif.
func ToFinding(agentID string, d Discovery) agent.Finding {
	return agent.Finding{
		AgentID:     agentID,
		RuleID:      discoveryRuleID,
		Level:       discoveryRuleLevel,
		Description: fmt.Sprintf("Actif découvert %s:%d", d.Target.Host, d.Target.Port),
		Groups:      []string{"asset-discovery"},
		Fingerprint: d.Fingerprint,
	}
}
