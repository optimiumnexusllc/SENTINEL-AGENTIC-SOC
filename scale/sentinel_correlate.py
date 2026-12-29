#!/usr/bin/env python3
"""sentinel_correlate.py — correlation multi-evenements au niveau du bus.

Un connecteur voit UN evenement : sur un echec d'authentification, il ne peut donc
honnetement affirmer que `T1110` (force brute generique). Le MOTIF n'est visible
qu'en AGREGEANT plusieurs echecs. Ce module agrege par (tenant, IP source) sur une
fenetre glissante et derive la SOUS-TECHNIQUE precise, seulement quand l'agregat la
prouve :

  - `T1110.001` Devinette de mot de passe : une source, UN compte, >= GUESS_MIN_ATTEMPTS echecs ;
  - `T1110.003` Pulverisation de mots de passe : une source, >= SPRAY_MIN_USERS comptes
    distincts, peu d'essais chacun (<= SPRAY_MAX_PER_USER) ;
  - `T1110.004` Bourrage d'identifiants : une source, >= STUFF_MIN_USERS comptes distincts.

Deterministe, stdlib. Cloisonne par tenant (une IP frappant le tenant A ne correle
jamais avec le tenant B). La detection derivee est une enveloppe OCSF-lite IDENTIQUE
a celles des connecteurs : meme bus, meme enrichissement ATT&CK, meme playbook
(pb-brute-force via le groupe authentication_failed).
"""
import json
import sys
from collections import deque

from sentinel_connectors import _envelope, _dedupe_observables, _sev

# Techniques emises par les connecteurs : echec (T1110) et succes (T1078) d'auth.
PARENT_TECHNIQUE = "T1110"
SUCCESS_TECHNIQUE = "T1078"
WINDOW_SECONDS = 300
GUESS_MIN_ATTEMPTS = 8   # un seul compte, essais repetes -> devinette
SPRAY_MIN_USERS = 5      # plusieurs comptes, peu d'essais chacun -> pulverisation
SPRAY_MAX_PER_USER = 3
STUFF_MIN_USERS = 15     # tres large eventail de comptes -> bourrage d'identifiants
COMPROMISE_MIN_FAILS = 3  # rafale d'echecs pour UN compte PUIS succes -> compromission
_MS = 1000

# (technique, tactique, severite, libelle de motif) par type d'attaque derive.
_GUESS = ("T1110.001", "TA0006", "high", "devinette")
_SPRAY = ("T1110.003", "TA0006", "high", "pulverisation")
_STUFF = ("T1110.004", "TA0006", "critical", "bourrage")
_COMPROMISE = ("T1078", "TA0001", "critical", "compromission probable")


def _obs_value(env, types):
    for o in env.get("observables") or []:
        if isinstance(o, dict) and o.get("type") in types:
            return o.get("value")
    return None


# Resultat d'authentification porte par l'enveloppe : echec (T1110) ou succes (T1078).
FAIL = "fail"
SUCCESS = "success"
_OUTCOME = {PARENT_TECHNIQUE: FAIL, SUCCESS_TECHNIQUE: SUCCESS}


def _auth_signal(env):
    """(tenant, ip, user, ts_ms, outcome) si l'enveloppe est un evenement
    d'authentification correlable (echec T1110 ou succes T1078, IP et horodatage
    presents), sinon None."""
    if not isinstance(env, dict):
        return None
    outcome = _OUTCOME.get((env.get("finding") or {}).get("mitre"))
    if outcome is None:
        return None
    ip = _obs_value(env, ("ip",)) or (env.get("device") or {}).get("ip")
    ts = env.get("time_ms")
    if ip in (None, "") or ts is None:
        return None  # sans source ni temps, pas de correlation honnete possible
    user = _obs_value(env, ("user", "email"))
    return (str(env.get("tenant") or "default"), str(ip), user, int(ts), outcome)


class CredentialAttackDetector:
    """Detecteur a fenetre glissante par (tenant, IP source). `observe(env)` renvoie
    la liste (0 ou 1) des detections derivees declenchees par cet evenement :
      - sur un ECHEC : pulverisation / devinette / bourrage (motif sur les echecs) ;
      - sur un SUCCES : compromission probable si ce compte avait essuye une rafale
        d'echecs depuis la meme IP dans la fenetre (echecs PUIS succes -> T1078)."""

    def __init__(self, window_seconds=WINDOW_SECONDS, spray_min_users=SPRAY_MIN_USERS,
                 spray_max_per_user=SPRAY_MAX_PER_USER, guess_min_attempts=GUESS_MIN_ATTEMPTS,
                 stuff_min_users=STUFF_MIN_USERS, compromise_min_fails=COMPROMISE_MIN_FAILS):
        self.window_ms = int(window_seconds) * _MS
        self.spray_min_users = int(spray_min_users)
        self.spray_max_per_user = int(spray_max_per_user)
        self.guess_min_attempts = int(guess_min_attempts)
        self.stuff_min_users = int(stuff_min_users)
        self.compromise_min_fails = int(compromise_min_fails)
        self._win = {}       # (tenant, ip) -> deque[(ts_ms, user, outcome)]
        self._emitted = {}   # (tenant, ip) -> set de signatures deja emises pour cette salve

    def observe(self, env):
        sig = _auth_signal(env)
        if sig is None:
            return []
        tenant, ip, user, ts, outcome = sig
        key = (tenant, ip)
        win = self._win.setdefault(key, deque())
        win.append((ts, user, outcome))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:                       # salve retombee : rearme la deduplication
            self._emitted.pop(key, None)
            return []
        if outcome == SUCCESS:
            return self._on_success(tenant, ip, user, ts, win, key)
        return self._on_failure(tenant, ip, ts, win, key)

    def _on_failure(self, tenant, ip, ts, win, key):
        counts = {}
        for _, u, o in win:
            if o == FAIL and u not in (None, ""):
                counts[u] = counts.get(u, 0) + 1
        distinct = len(counts)
        max_per_user = max(counts.values()) if counts else 0
        derived = self._classify(distinct, max_per_user)
        if derived is None:
            return []
        subtech, tactic, sev, label = derived
        if not self._claim(key, subtech):
            return []
        detail = f"{distinct} compte(s), {sum(counts.values())} echec(s)"
        return [self._detection(tenant, ip, ts, subtech, tactic, sev, label, detail, distinct)]

    def _on_success(self, tenant, ip, user, ts, win, key):
        if user in (None, ""):
            return []                     # succes anonyme : pas d'attribution honnete
        fails = sum(1 for _, u, o in win if o == FAIL and u == user)
        if fails < self.compromise_min_fails:
            return []
        if not self._claim(key, (SUCCESS, user)):
            return []
        subtech, tactic, sev, label = _COMPROMISE
        detail = f"compte {user} apres {fails} echec(s) puis succes"
        return [self._detection(tenant, ip, ts, subtech, tactic, sev, label, detail, 1,
                                rule_id="authentication_success")]

    def _claim(self, key, signature):
        """Vrai une seule fois par signature et par salve (pas de doublon)."""
        seen = self._emitted.setdefault(key, set())
        if signature in seen:
            return False
        seen.add(signature)
        return True

    def _classify(self, distinct, max_per_user):
        if distinct == 1 and max_per_user >= self.guess_min_attempts:
            return _GUESS
        if distinct >= self.stuff_min_users:
            return _STUFF
        if distinct >= self.spray_min_users and max_per_user <= self.spray_max_per_user:
            return _SPRAY
        return None

    def _detection(self, tenant, ip, ts, subtech, tactic, sev, label, detail, distinct,
                   rule_id="authentication_failed"):
        window_s = self.window_ms // _MS
        msg = f"Correlation {label} : {ip} -> {detail} en {window_s}s"
        return _envelope(
            "authentication", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "source_ip": ip, "distinct_users": distinct,
                 "window_seconds": window_s},
            mitre=subtech, tactic=tactic, rule_id=rule_id,
            device={"hostname": None, "uid": None, "ip": ip},
            observables=_dedupe_observables([("ip", ip)]))


def correlate(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur neuf et renvoie toutes les
    detections derivees, dans l'ordre de declenchement."""
    det = CredentialAttackDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


EVENTS_TOPIC = "events"
DETECTIONS_TOPIC = "detections"


def correlate_bus(bus, group="correlator", source=EVENTS_TOPIC, dest=DETECTIONS_TOPIC,
                  max_records=5000, commit=True, **kwargs):
    """Ferme la boucle du bus : consomme chaque topic `source.<tenant>`, corrèle PAR
    TENANT (détecteur dédié, donc jamais de mélange inter-tenant) et publie les
    détections dérivées sur `dest.<tenant>`. Commit d'offset pour une reprise exacte.
    Renvoie {tenant: nb_detections_publiees}.

    Note (honnêteté) : la corrélation évalue le LOT lu depuis l'offset commité ; un
    motif à cheval sur deux lots est vu au lot suivant tant que la fenêtre le couvre.
    """
    prefix = source + "."
    out = {}
    for topic in bus.topics():
        if not topic.startswith(prefix) or topic.endswith(bus.DLQ_SUFFIX):
            continue
        tenant = topic[len(prefix):]
        cons = bus.consumer(group, topic)
        records = cons.poll(max_records=max_records)
        if not records:
            continue
        det = CredentialAttackDetector(**kwargs)
        published, last_off = 0, cons.committed()
        for off, rec in records:
            for d in det.observe(rec.get("v")):
                bus.publish(dest, d, tenant=tenant)
                published += 1
            last_off = off + 1
        if commit:
            cons.commit(last_off)
        if published:
            out[tenant] = published
    return out


def _main(argv=None):
    """CLI : lit des enveloppes normalisees (JSONL sur fichier ou '-') et imprime les
    detections derivees (une par ligne)."""
    argv = list(sys.argv[1:] if argv is None else argv)
    path = argv[0] if argv else "-"
    stream = sys.stdin if path == "-" else open(path, encoding="utf-8")
    try:
        envs = [json.loads(line) for line in stream if line.strip()]
    finally:
        if stream is not sys.stdin:
            stream.close()
    for d in correlate(envs):
        sys.stdout.write(json.dumps(d, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
