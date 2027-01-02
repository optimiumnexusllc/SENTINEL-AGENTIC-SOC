#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · CLI `sentinel-scale`.

Point d'entree unique de l'edition Scale (capacites activables, Couche 0-5).
stdlib only. Lit la conf depuis l'environnement (charge par le wrapper shell
depuis /etc/sentinel-soc/scale.env + sentinel-soc.conf).

Commandes :
  status                      carte des capacites (couche, backend, etat)
  chains [--detections F]     inventaire des chaines XDR ; couverture observee (fichier)
  chains --from-bus --tenant  couverture observee lue sur le bus (detections.<tenant>)
  chains --from-bus --all-tenants  couverture plateforme agregee (tous les tenants)
  bus stats                   topics, offsets, taille, lag, DLQ
  bus tail <topic> [-n N]     derniers N enregistrements d'un topic
  bus replay <topic> [...]    rejeu (par temps/offset, ou depuis une DLQ)
  bus dlq [<topic>]           inspecte les DLQ (toutes, ou celle d'un topic)
  bus compact <topic> [...]   retention (par age ou nb de segments)
  bridge --once|--run         pont d'ingestion Wazuh -> bus
  connectors sources          sources d'ingestion prises en charge
  connectors normalize <f>    normalise un evenement brut -> OCSF-lite
  connectors ingest <f>       normalise un JSONL et publie sur le bus
  connectors correlate <f>    correle des echecs d'auth -> sous-technique de force brute
  connectors detect           boucle du bus : events.<tenant> -> correle -> detections.<tenant>
"""
import argparse
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, "/opt/sentinel-soc/scale")
import capabilities  # noqa: E402
import sentinel_bus  # noqa: E402
import sentinel_connectors  # noqa: E402
import sentinel_correlate  # noqa: E402
import sentinel_bench  # noqa: E402
import export_correlation_chains  # noqa: E402

C = {"r": "\033[0m", "b": "\033[1m", "dim": "\033[2m", "g": "\033[32m",
     "y": "\033[33m", "c": "\033[36m", "red": "\033[31m"}
if not sys.stdout.isatty() or os.environ.get("NO_COLOR"):
    C = {k: "" for k in C}

STATUS_TAG = {"ga": f"{C['g']}GA{C['r']}", "beta": f"{C['y']}beta{C['r']}",
              "planned": f"{C['dim']}planned{C['r']}"}


def _bus_cfg():
    return {
        "BUS_DIR": os.environ.get("BUS_DIR", "/var/lib/sentinel-soc/scale/bus"),
        "BUS_BACKEND": os.environ.get("BUS_BACKEND", "file"),
        "BUS_SEGMENT_BYTES": os.environ.get("BUS_SEGMENT_BYTES", 8 * 1024 * 1024),
        "BUS_FSYNC": os.environ.get("BUS_FSYNC", "false"),
        "BUS_KAFKA_BROKERS": os.environ.get("BUS_KAFKA_BROKERS", ""),
    }


def _bus():
    return sentinel_bus.Bus(cfg=_bus_cfg())


# ------------------------------------------------------------------- status
def cmd_status(args):
    rows = capabilities.summary_rows()
    master = rows[0]["master"] if rows else False
    state = f"{C['g']}ACTIVE{C['r']}" if master else f"{C['dim']}desactivee (SCALE_ENABLED=false){C['r']}"
    print(f"{C['b']}SENTINEL-AGENTIC-SOC — edition Scale :{C['r']} {state}\n")
    cur_layer = None
    for cap in rows:
        if cap["layer"] != cur_layer:
            cur_layer = cap["layer"]
            print(f"{C['c']}{capabilities.LAYER_NAMES[cur_layer]}{C['r']}")
        mark = f"{C['g']}●{C['r']}" if cap["enabled"] else f"{C['dim']}○{C['r']}"
        roi = f"{C['dim']}ROI{cap['roi']}{C['r']}"
        back = f"{C['dim']}[{cap['active_backend']}]{C['r']}"
        print(f"  {mark} {cap['name']:<52} {STATUS_TAG[cap['status']]:<16} {roi} {back}")
    print(f"\n{C['dim']}● active  ○ inactive · activez une capacite via son flag "
          f"dans /etc/sentinel-soc/scale.env (SCALE_ENABLED=true requis).{C['r']}")
    if args.json:
        print(json.dumps(rows, default=str))


# ------------------------------------------------------------------- chains
_SEV_TAG = {
    "critical": f"{C['red']}critique{C['r']}",
    "high": f"{C['y']}elevee{C['r']}",
    "medium": f"{C['c']}moyenne{C['r']}",
}


def _load_detections(path):
    """Lit un JSONL de detections (enveloppes Scale) depuis un fichier ou '-' (stdin).
    Ignore les lignes vides ; une ligne JSON invalide interrompt avec une erreur claire."""
    stream = sys.stdin if path == "-" else open(path, encoding="utf-8")
    try:
        out = []
        for num, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise SystemExit(f"detections : ligne {num} JSON invalide : {exc}")
        return out
    finally:
        if stream is not sys.stdin:
            stream.close()


def _count_label(c):
    if c["count"] == 0:
        return "—"
    return f"{c['count']} (7j {c['count7d']} · 30j {c['count30d']})"


def _read_bus_detections(tenant):
    """Lit toutes les detections publiees sur le bus pour un tenant (topic
    detections.<tenant>). Renvoie (liste d'enveloppes, nombre d'enregistrements). Topic
    absent ou vide -> ([], 0) : degradation honnete (couverture a zero, pas d'erreur)."""
    bus = _bus()
    topic = sentinel_bus.topic_for("detections", tenant)
    head = bus.backend.head(topic)
    if head <= 0:
        return [], 0
    recs = bus.backend.read(topic, from_offset=0, max_records=head)
    dets = [rec.get("v") for _off, rec in recs if isinstance(rec, dict)]
    return [d for d in dets if isinstance(d, dict)], head


_DETECTIONS_PREFIX = "detections."
_DLQ_SUFFIX = ".dlq"


def _read_bus_all_detections():
    """Lit les detections de TOUS les topics detections.<tenant> du bus (vue plateforme).
    Renvoie (liste d'enveloppes, nombre total d'enregistrements, liste triee des tenants).
    Les topics DLQ sont ignores. Aucun topic -> ([], 0, [])."""
    bus = _bus()
    dets = []
    total = 0
    tenants = set()
    for topic in bus.topics():
        if not topic.startswith(_DETECTIONS_PREFIX) or topic.endswith(_DLQ_SUFFIX):
            continue
        head = bus.backend.head(topic)
        if head <= 0:
            continue
        tenants.add(topic[len(_DETECTIONS_PREFIX):])
        for _off, rec in bus.backend.read(topic, from_offset=0, max_records=head):
            if isinstance(rec, dict) and isinstance(rec.get("v"), dict):
                dets.append(rec["v"])
                total += 1
    return dets, total, sorted(tenants)


def cmd_chains(args):
    """Inventaire des chaines de correlation XDR du moteur Scale, ordonne selon la
    kill-chain ATT&CK. Meme source que le portail (export_correlation_chains.build) :
    aucune derive possible entre la console et la vue analyste. Avec --detections, superpose
    la couverture OBSERVEE d'un tenant (memes semantiques que buildChainCoverage du portail)."""
    all_tenants = getattr(args, "all_tenants", False)
    if all_tenants and not getattr(args, "from_bus", False):
        raise SystemExit("chains --all-tenants : valable uniquement avec --from-bus")
    if all_tenants and args.tenant:
        raise SystemExit("chains : --all-tenants et --tenant sont mutuellement exclusifs")
    if getattr(args, "from_bus", False) and all_tenants:
        dets, bus_records, tenants = _read_bus_all_detections()
        data = export_correlation_chains.coverage(dets, tenant=None)
        data["from_bus"] = True
        data["all_tenants"] = True
        data["bus_records"] = bus_records
        data["tenants"] = tenants
    elif getattr(args, "from_bus", False):
        if not args.tenant:
            raise SystemExit("chains --from-bus : --tenant <id> requis (topic detections.<tenant>)")
        dets, bus_records = _read_bus_detections(args.tenant)
        data = export_correlation_chains.coverage(dets, tenant=args.tenant)
        data["from_bus"] = True
        data["bus_records"] = bus_records
    elif args.detections is not None:
        dets = _load_detections(args.detections)
        data = export_correlation_chains.coverage(dets, tenant=args.tenant)
    else:
        data = export_correlation_chains.build()
    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return
    observed = data.get("observed", False)
    if observed and data.get("all_tenants"):
        nb = len(data.get("tenants", []))
        print(f"{C['b']}SENTINEL-AGENTIC-SOC — Couverture detection XDR (plateforme){C['r']} "
              f"({data['active_count']} active(s) sur {data['count']} · {nb} tenant(s))\n")
    elif observed:
        scope = f" · tenant {data['tenant']}" if data.get("tenant") else ""
        print(f"{C['b']}SENTINEL-AGENTIC-SOC — Couverture detection XDR{C['r']} "
              f"({data['active_count']} active(s) sur {data['count']}{scope})\n")
    else:
        print(f"{C['b']}SENTINEL-AGENTIC-SOC — Chaines de correlation XDR{C['r']} "
              f"({data['count']})\n")
    for c in data["chains"]:
        sev = _SEV_TAG.get(c["severity"], c["severity"])
        techs = ", ".join(c["techniques"])
        if observed:
            mark = f"{C['g']}●{C['r']}" if c["active"] else f"{C['dim']}○{C['r']}"
            print(f"  {mark} {C['c']}{c['tactic']} {c['tactic_label']:<22}{C['r']} "
                  f"{c['label']:<34} {C['dim']}{c['technique']:<8}{C['r']} "
                  f"{sev:<22} {_count_label(c)}")
        else:
            print(f"  {C['c']}{c['tactic']} {c['tactic_label']:<22}{C['r']} "
                  f"{c['label']:<34} {C['dim']}{c['technique']:<8}{C['r']} "
                  f"rule_id={c['rule_id']:<22} {sev}")
        if techs != c["technique"]:
            print(f"      {C['dim']}techniques : {techs}{C['r']}")
    if observed:
        if data.get("all_tenants"):
            tenants = data.get("tenants", [])
            rec = data.get("bus_records", 0)
            who = ", ".join(tenants) if tenants else "aucun"
            src = (f"agrege sur tout le bus : {rec} detection(s) de {len(tenants)} tenant(s) ({who})"
                   if rec else "aucune detection sur le bus (aucun topic detections.*) — "
                   "couverture a zero, rien masque")
            print(f"\n{C['dim']}Source : {src}.{C['r']}")
        elif data.get("from_bus"):
            rec = data.get("bus_records", 0)
            src = (f"lu sur le bus : {rec} detection(s) (topic detections.{data.get('tenant')})"
                   if rec else f"bus vide pour ce tenant (topic detections.{data.get('tenant')}) — "
                   f"couverture a zero, rien masque")
            print(f"\n{C['dim']}Source : {src}.{C['r']}")
        print(f"\n{C['dim']}● active  ○ inactive · une detection compte pour la chaine de sa "
              f"technique parente ; sans horodatage -> au total mais dans aucune fenetre (honnetete).{C['r']}")
    else:
        print(f"\n{C['dim']}Source unique : moteur Scale (sentinel_correlate.CORRELATION_CHAINS), "
              f"exporte vers le portail. Le bus derive une detection par salve, cloisonnee par tenant.{C['r']}")


# ------------------------------------------------------------------- bus
def cmd_bus_stats(args):
    bus = _bus()
    groups = [g for g in (args.groups or "").split(",") if g.strip()]
    st = bus.stats(groups=groups)
    if args.json:
        print(json.dumps(st, indent=2))
        return
    print(f"{C['b']}Bus{C['r']} backend={st['backend']} root={st['root']}")
    if not st["topics"]:
        print(f"  {C['dim']}aucun topic (le pont n'a encore rien publie){C['r']}")
        return
    print(f"  {'TOPIC':<34}{'HEAD':>9}{'TAILLE':>12}   LAG")
    for t in st["topics"]:
        name = t["topic"]
        tag = f" {C['red']}(DLQ){C['r']}" if t["is_dlq"] else ""
        lag = " ".join(f"{g}={v}" for g, v in t["lag"].items())
        print(f"  {name:<34}{t['head']:>9}{_h(t['bytes']):>12}   {lag}{tag}")


def cmd_bus_tail(args):
    bus = _bus()
    head = bus.backend.head(args.topic)
    start = max(0, head - args.n)
    recs = bus.backend.read(args.topic, from_offset=start, max_records=args.n)
    for off, rec in recs:
        v = rec.get("v")
        if args.json:
            print(json.dumps(rec, ensure_ascii=False))
        else:
            msg = v.get("message") if isinstance(v, dict) else v
            ten = v.get("tenant") if isinstance(v, dict) else ""
            ts = time.strftime("%H:%M:%S", time.localtime((rec.get("t") or 0) / 1000))
            print(f"  {C['dim']}{off:>8}{C['r']} {ts} {C['c']}{ten or '-':<10}{C['r']} {msg}")
    if not recs:
        print(f"  {C['dim']}topic vide{C['r']}")


def cmd_bus_replay(args):
    bus = _bus()
    since = until = None
    if args.since_min:
        since = int((time.time() - args.since_min * 60) * 1000)
    if args.until_min:
        until = int((time.time() - args.until_min * 60) * 1000)
    n = bus.replay(args.topic, dest_topic=args.to, since_ms=since, until_ms=until,
                   from_offset=args.from_offset, limit=args.limit)
    dest = args.to or ("(auto-DLQ)" if args.topic.endswith(".dlq") else "(aucune destination)")
    print(f"{C['g']}{n}{C['r']} enregistrement(s) rejoue(s) de '{args.topic}' -> {dest}")


def cmd_bus_dlq(args):
    bus = _bus()
    dlqs = [t for t in bus.topics() if t.endswith(".dlq")]
    if args.topic:
        dlqs = [args.topic if args.topic.endswith(".dlq") else args.topic + ".dlq"]
    if not dlqs:
        print(f"  {C['g']}aucune DLQ — aucun message empoisonne{C['r']}")
        return
    for dlq in dlqs:
        head = bus.backend.head(dlq)
        print(f"{C['red']}{dlq}{C['r']} : {head} message(s)")
        for off, rec in bus.backend.read(dlq, from_offset=max(0, head - args.n),
                                         max_records=args.n):
            v = rec.get("v") or {}
            err = v.get("error", "")
            print(f"  {C['dim']}{off:>6}{C['r']} {err[:120]}")


def cmd_bus_compact(args):
    bus = _bus()
    removed = bus.compact(args.topic, keep_segments=args.keep_segments,
                          max_age_s=(args.max_age_days * 86400 if args.max_age_days else None))
    print(f"{removed} segment(s) supprime(s) sur '{args.topic}'")


def cmd_bus_compact_all(args):
    """Retention sur tous les topics (hors DLQ, conservees plus longtemps)."""
    bus = _bus()
    total = 0
    for t in bus.topics():
        age = args.dlq_max_age_days if t.endswith(".dlq") else args.max_age_days
        total += bus.compact(t, max_age_s=(age * 86400 if age else None))
    print(f"{total} segment(s) supprime(s) sur {len(bus.topics())} topic(s)")


INGEST_DLQ_TOPIC = "events.ingest.dlq"


def cmd_conn_sources(args):
    for s in sentinel_connectors.SOURCES:
        print(f"  {s}")


def cmd_conn_correlate(args):
    """Correle des enveloppes normalisees (JSONL) et imprime les detections derivees
    (pulverisation / devinette / bourrage d'identifiants)."""
    docs = _read_json_docs(args.file, True)
    derived = sentinel_correlate.correlate(docs, window_seconds=args.window)
    print(json.dumps(derived, indent=2, ensure_ascii=False))


def cmd_conn_detect(args):
    """Boucle du bus : consomme events.<tenant>, correle, publie detections.<tenant>."""
    published = sentinel_correlate.correlate_bus(_bus(), window_seconds=args.window)
    total = sum(published.values())
    print(json.dumps({"published": published, "total": total}, indent=2, ensure_ascii=False))


def _read_json_docs(path, lines):
    """Lit un document JSON (ou JSONL si `lines`) depuis un fichier ou stdin."""
    text = sys.stdin.read() if path == "-" else open(path, encoding="utf-8").read()
    if lines:
        return [json.loads(ln) for ln in text.splitlines() if ln.strip()]
    doc = json.loads(text)
    return doc if isinstance(doc, list) else [doc]


def cmd_conn_normalize(args):
    docs = _read_json_docs(args.file, args.jsonl)
    envs, errs = sentinel_connectors.ingest(
        docs, source=args.source or None, default_tenant=args.tenant)
    out = envs[0] if (len(envs) == 1 and not args.jsonl) else envs
    print(json.dumps({"normalized": out, "errors": errs} if errs or args.jsonl else out,
                     indent=2, ensure_ascii=False))


def cmd_conn_ingest(args):
    docs = _read_json_docs(args.file, True)
    envs, errs = sentinel_connectors.ingest(
        docs, source=args.source or None, default_tenant=args.tenant)
    bus = _bus()
    published = 0
    for env in envs:
        bus.publish(args.topic, env, tenant=env.get("tenant"),
                    key=env.get("finding", {}).get("rule_id"))
        published += 1
    for err in errs:
        bus.backend.publish(INGEST_DLQ_TOPIC, {**err, "ts": int(time.time() * 1000)})
    print(json.dumps({"published": published, "dlq": len(errs), "topic": args.topic}))


def cmd_bench(args):
    rep = sentinel_bench.run(n=args.events, fsync=args.fsync)
    if args.json:
        print(json.dumps(rep, indent=2, ensure_ascii=False))
        return
    h = rep["host"]
    print(f"{C['b']}Banc d'essai de debit{C['r']} — {rep['events']} evenements · "
          f"{h['cpu_count']} cœurs · backend {h['backend']} · fsync={str(h['fsync']).lower()}")
    print(f"  {C['dim']}Chiffres RELATIFS a cet environnement de mesure, pas une promesse de production.{C['r']}\n")
    st = rep["stages"]
    rows = [
        ("Normalisation (multi-source)", st["normalize"]["eps"], ""),
        ("Publication (bus fichier)", st["publish"]["eps"],
         f"p50 {st['publish']['p50_ms']} ms · p99 {st['publish']['p99_ms']} ms"),
        ("Consommation", st["consume"]["eps"], f"perte {st['consume']['loss']}"),
        ("Bout-en-bout (normalise+publie)", st["end_to_end"]["eps"],
         f"{st['end_to_end']['dropped']} rejete(s)"),
    ]
    for label, eps, extra in rows:
        print(f"  {C['g']}{eps:>12,.1f}{C['r']} ev/s  {C['b']}{label}{C['r']}  {C['dim']}{extra}{C['r']}")
    daily = int(st["end_to_end"]["eps"] * 86400)
    print(f"\n  {C['dim']}~{daily:,} evenements/jour en bout-en-bout sur une cellule (backend fichier).{C['r']}")


def cmd_bridge(args):
    # delegue au module de pont (memes variables d'env)
    import sentinel_bus_bridge
    bridge = sentinel_bus_bridge.Bridge()
    if args.run:
        bridge.run()
    else:
        pub, dlq = bridge.drain_once()
        print(json.dumps({"published": pub, "dlq": dlq}))


def _h(n):
    for unit in ("o", "Ko", "Mo", "Go"):
        if n < 1024:
            return f"{n:.0f}{unit}" if unit == "o" else f"{n:.1f}{unit}"
        n /= 1024
    return f"{n:.1f}To"


def build_parser():
    p = argparse.ArgumentParser(prog="sentinel-scale",
                                description="SENTINEL-AGENTIC-SOC — edition Scale")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("status", help="carte des capacites activables")
    s.add_argument("--json", action="store_true")
    s.set_defaults(func=cmd_status)

    ch = sub.add_parser("chains", help="inventaire des chaines de correlation XDR (meme source que le portail)")
    ch.add_argument("--json", action="store_true")
    ch.add_argument("--tenant", help="filtre/etiquette le tenant pour la couverture observee")
    src = ch.add_mutually_exclusive_group()
    src.add_argument("--detections", help="JSONL de detections (fichier ou -) : superpose la couverture observee")
    src.add_argument("--from-bus", action="store_true",
                     help="lit les detections du bus (topic detections.<tenant>) ; requiert --tenant")
    ch.add_argument("--all-tenants", action="store_true",
                    help="avec --from-bus : agrege la couverture sur tous les topics detections.*")
    ch.set_defaults(func=cmd_chains)

    bus = sub.add_parser("bus", help="operations sur le bus semantique")
    bsub = bus.add_subparsers(dest="bcmd", required=True)

    st = bsub.add_parser("stats", help="topics, offsets, lag, DLQ")
    st.add_argument("--groups", default="copilot", help="groupes consommateurs (csv)")
    st.add_argument("--json", action="store_true")
    st.set_defaults(func=cmd_bus_stats)

    ta = bsub.add_parser("tail", help="derniers enregistrements d'un topic")
    ta.add_argument("topic")
    ta.add_argument("-n", type=int, default=20)
    ta.add_argument("--json", action="store_true")
    ta.set_defaults(func=cmd_bus_tail)

    rp = bsub.add_parser("replay", help="rejeu par temps/offset ou depuis une DLQ")
    rp.add_argument("topic")
    rp.add_argument("--to", help="topic de destination")
    rp.add_argument("--since-min", type=float, help="depuis N minutes")
    rp.add_argument("--until-min", type=float, help="jusqu'a N minutes avant maintenant")
    rp.add_argument("--from-offset", type=int, default=0)
    rp.add_argument("--limit", type=int, default=1000000)
    rp.set_defaults(func=cmd_bus_replay)

    dq = bsub.add_parser("dlq", help="inspecte les DLQ")
    dq.add_argument("topic", nargs="?")
    dq.add_argument("-n", type=int, default=20)
    dq.set_defaults(func=cmd_bus_dlq)

    cp = bsub.add_parser("compact", help="retention (age ou nb de segments)")
    cp.add_argument("topic")
    cp.add_argument("--keep-segments", type=int)
    cp.add_argument("--max-age-days", type=float)
    cp.set_defaults(func=cmd_bus_compact)

    ca = bsub.add_parser("compact-all", help="retention sur tous les topics")
    ca.add_argument("--max-age-days", type=float, default=7)
    ca.add_argument("--dlq-max-age-days", type=float, default=30)
    ca.set_defaults(func=cmd_bus_compact_all)

    br = sub.add_parser("bridge", help="pont d'ingestion Wazuh -> bus")
    g = br.add_mutually_exclusive_group()
    g.add_argument("--once", action="store_true")
    g.add_argument("--run", action="store_true")
    br.set_defaults(func=cmd_bridge)

    bn = sub.add_parser("bench", help="banc d'essai de debit d'ingestion (normalisation, bus, bout-en-bout)")
    bn.add_argument("--events", type=int, default=5000)
    bn.add_argument("--fsync", action="store_true", help="fsync a chaque ecriture (durabilite stricte, plus lent)")
    bn.add_argument("--json", action="store_true")
    bn.set_defaults(func=cmd_bench)

    cn = sub.add_parser("connectors", help="ingestion multi-source (EDR/cloud/identite) -> OCSF")
    cs = cn.add_subparsers(dest="ccmd", required=True)
    cs.add_parser("sources", help="sources prises en charge").set_defaults(func=cmd_conn_sources)
    nz = cs.add_parser("normalize", help="normalise un evenement (fichier JSON/JSONL ou -)")
    nz.add_argument("file")
    nz.add_argument("--source", default="", choices=["", *sentinel_connectors.SOURCES])
    nz.add_argument("--tenant", default="default")
    nz.add_argument("--jsonl", action="store_true", help="une entree JSON par ligne")
    nz.set_defaults(func=cmd_conn_normalize)
    ig = cs.add_parser("ingest", help="normalise un JSONL et publie sur le bus (events.<tenant>)")
    ig.add_argument("file")
    ig.add_argument("--source", default="", choices=["", *sentinel_connectors.SOURCES])
    ig.add_argument("--tenant", default="default")
    ig.add_argument("--topic", default="events")
    ig.set_defaults(func=cmd_conn_ingest)
    co = cs.add_parser("correlate", help="correle des echecs d'auth -> sous-technique de force brute")
    co.add_argument("file", nargs="?", default="-", help="JSONL d'enveloppes normalisees (defaut: stdin)")
    co.add_argument("--window", type=int, default=sentinel_correlate.WINDOW_SECONDS, help="fenetre glissante (s)")
    co.set_defaults(func=cmd_conn_correlate)
    dt = cs.add_parser("detect", help="boucle du bus : events.<tenant> -> correle -> detections.<tenant>")
    dt.add_argument("--window", type=int, default=sentinel_correlate.WINDOW_SECONDS, help="fenetre glissante (s)")
    dt.set_defaults(func=cmd_conn_detect)
    return p


def main():
    args = build_parser().parse_args()
    try:
        args.func(args)
    except sentinel_bus.BusError as exc:
        print(f"{C['red']}erreur bus:{C['r']} {exc}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
