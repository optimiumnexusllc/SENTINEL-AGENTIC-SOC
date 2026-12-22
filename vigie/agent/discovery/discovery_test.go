package discovery

import (
	"context"
	"testing"

	agent "github.com/optimiumnexusllc/sentinel-agentic-soc/vigie/agent"
)

// fakeProber renvoie, pour chaque cible, les réponses d'une file (une par passe).
type fakeProber struct {
	answers map[Target][]bool
	calls   map[Target]int
}

func (f *fakeProber) Probe(_ context.Context, t Target) bool {
	i := f.calls[t]
	f.calls[t]++
	seq := f.answers[t]
	if i < len(seq) {
		return seq[i]
	}
	return false
}

func newFake(a map[Target][]bool) *fakeProber {
	return &fakeProber{answers: a, calls: map[Target]int{}}
}

func TestConfirmsStableService_AndRejectsFlappy(t *testing.T) {
	stable := Target{Host: "10.0.0.1", Port: 443}  // 3/3
	flappy := Target{Host: "10.0.0.2", Port: 22}   // 1/3 -> sous le seuil
	majority := Target{Host: "10.0.0.3", Port: 80} // 2/3 -> confirmé
	never := Target{Host: "10.0.0.4", Port: 3306}  // 0/3 -> absent du résultat

	p := newFake(map[Target][]bool{
		stable:   {true, true, true},
		flappy:   {true, false, false},
		majority: {false, true, true},
		never:    {false, false, false},
	})
	res := New(p).Run(context.Background(), []Target{stable, flappy, majority, never})

	// never n'est jamais vu -> non listé ; les 3 autres le sont.
	if len(res) != 3 {
		t.Fatalf("attendu 3 cibles vues, got %d (%+v)", len(res), res)
	}
	byTarget := map[Target]Discovery{}
	for _, d := range res {
		byTarget[d.Target] = d
	}
	if !byTarget[stable].Confirmed || byTarget[stable].Seen != 3 {
		t.Errorf("stable doit être confirmé 3/3: %+v", byTarget[stable])
	}
	if byTarget[flappy].Confirmed || byTarget[flappy].Seen != 1 {
		t.Errorf("flappy (1/3) ne doit pas être confirmé: %+v", byTarget[flappy])
	}
	if !byTarget[majority].Confirmed || byTarget[majority].Seen != 2 {
		t.Errorf("majority (2/3) doit être confirmé: %+v", byTarget[majority])
	}
}

func TestDeterministicOrder(t *testing.T) {
	a := Target{Host: "10.0.0.5", Port: 80}
	b := Target{Host: "10.0.0.5", Port: 22}
	c := Target{Host: "10.0.0.1", Port: 9999}
	p := newFake(map[Target][]bool{a: {true, true, true}, b: {true, true, true}, c: {true, true, true}})
	res := New(p).Run(context.Background(), []Target{a, b, c})
	// tri attendu : host puis port -> (10.0.0.1:9999), (10.0.0.5:22), (10.0.0.5:80)
	want := []Target{c, b, a}
	for i, d := range res {
		if d.Target != want[i] {
			t.Fatalf("ordre non déterministe à %d: %+v", i, res)
		}
	}
}

func TestFingerprintStableAndFeedsIdempotentKey(t *testing.T) {
	tg := Target{Host: "10.0.0.9", Port: 8080}
	if Fingerprint(tg) != Fingerprint(tg) {
		t.Error("empreinte instable")
	}
	if Fingerprint(tg) == Fingerprint(Target{Host: "10.0.0.9", Port: 8081}) {
		t.Error("deux cibles distinctes -> empreintes distinctes")
	}
	// La découverte alimente une clé d'idempotence stable (dédup à la redécouverte).
	d := Discovery{Target: tg, Fingerprint: Fingerprint(tg), Confirmed: true}
	f1 := ToFinding("host-1", d)
	f2 := ToFinding("host-1", d)
	if agent.IdempotencyKey(f1) != agent.IdempotencyKey(f2) {
		t.Error("une même découverte doit donner la même clé d'idempotence")
	}
	if f1.Groups[0] != "asset-discovery" {
		t.Errorf("groupe de découverte attendu: %v", f1.Groups)
	}
}

func TestConfirmedFilter(t *testing.T) {
	in := []Discovery{{Confirmed: true}, {Confirmed: false}, {Confirmed: true}}
	if len(Confirmed(in)) != 2 {
		t.Errorf("filtre confirmé incorrect: %d", len(Confirmed(in)))
	}
}
