#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · CLI `sentinel-content`.

Point d'entree du pack de contenu enterprise (feeds CTI, Atomic Red Team BAS,
sources de regles, playbooks IR). stdlib only. Lit la conf depuis l'environnement
(charge par le wrapper shell depuis /etc/sentinel-soc/content.env).

Commandes :
  status                      etat du pack et des capacites
  cti pull [feeds...]         recupere les IOC abuse.ch dans le store
  cti stats                   compte des IOC par type/source
  cti export <fichier.csv>    exporte le store IOC en CSV
  atomic coverage             couverture BAS (atomics vs techniques observees)
  rules sources               liste les sources de regles curees + licences
  playbooks list              catalogue des playbooks IR
  playbooks match <groupes>   playbooks pertinents pour des groupes de regle
  playbooks show <id>         rend un playbook en Markdown
  detections list             catalogue de detection ATT&CK (--tactic TAxxxx)
  detections coverage         couverture ATT&CK (techniques, tactiques, lacunes)
  detections enrich <f|->     enrichit une enveloppe OCSF-lite en detections
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, "/opt/sentinel-soc/content")
import sentinel_cti_feeds as cti        # noqa: E402
import sentinel_atomic as atomic        # noqa: E402
import sentinel_playbooks as playbooks  # noqa: E402
import sentinel_vex as vexgen           # noqa: E402
import sentinel_reg_timer as regtimer    # noqa: E402
import sentinel_detections as detections  # noqa: E402

C = {"r": "\033[0m", "b": "\033[1m", "dim": "\033[2m", "g": "\033[32m",
     "y": "\033[33m", "c": "\033[36m", "red": "\033[31m"}
if not sys.stdout.isatty() or os.environ.get("NO_COLOR"):
    C = {k: "" for k in C}


def _cfg():
    return {k: os.environ[k] for k in (
        "CTI_DIR", "CTI_TTL_DAYS", "ABUSECH_AUTH_KEY", "ATOMIC_DIR",
        "PLAYBOOKS_DIR", "RULE_SOURCES") if k in os.environ}


def _truthy(v):
    return str(v).strip().lower() in ("1", "true", "yes", "on")


def cmd_status(args):
    cfg = _cfg()
    master = _truthy(os.environ.get("CONTENT_ENABLED", "false"))
    state = f"{C['g']}ACTIVE{C['r']}" if master else f"{C['dim']}desactive (CONTENT_ENABLED=false){C['r']}"
    print(f"{C['b']}SENTINEL-AGENTIC-SOC — pack de contenu :{C['r']} {state}\n")
    caps = [
        ("Feeds CTI abuse.ch", "CONTENT_CTI_ENABLED", "ThreatFox/URLhaus/Feodo -> store IOC"),
        ("Atomic Red Team (BAS)", "CONTENT_ATOMIC_ENABLED", "catalogue d'emulation par technique"),
        ("Sources de regles", "CONTENT_RULES_ENABLED", "Sigma/YARA curees pour rule-sync"),
        ("Playbooks IR", "CONTENT_PLAYBOOKS_ENABLED", "modeles de reponse a incident"),
    ]
    for name, flag, desc in caps:
        on = master and _truthy(os.environ.get(flag, "false"))
        mark = f"{C['g']}●{C['r']}" if on else f"{C['dim']}○{C['r']}"
        print(f"  {mark} {name:<26} {C['dim']}{desc}{C['r']}")
    # quick inventory
    try:
        st = cti.IOCStore(cfg).stats()
        print(f"\n  IOC en store : {C['b']}{st['total']}{C['r']} {C['dim']}{st['by_source']}{C['r']}")
    except OSError:
        pass
    print(f"  Playbooks : {C['b']}{len(playbooks.load_all(cfg))}{C['r']}")
    cov = detections.coverage(playbooks.load_all(cfg))
    print(f"  Detection ATT&CK : {C['b']}{cov['techniques_total']}{C['r']} techniques · "
          f"{cov['tactics_covered']}/{cov['tactics_total']} tactiques · "
          f"{C['dim']}{cov['detection_only']} sans playbook{C['r']}")


def cmd_cti_pull(args):
    rep = cti.pull(_cfg(), feeds=args.feeds or None)
    for name, r in rep.items():
        if name == "_store":
            continue
        tag = {"ok": C["g"], "skipped": C["y"], "error": C["red"]}.get(r.get("status"), "")
        extra = (f"+{r.get('added', 0)} / maj {r.get('updated', 0)}"
                 if r.get("status") == "ok" else r.get("reason") or r.get("error") or "")
        print(f"  {tag}{r.get('status'):<8}{C['r']} {name:<12} {extra}")
    print(f"\n  store : {rep['_store']['total']} IOC {rep['_store']['by_type']}")


def cmd_cti_stats(args):
    print(json.dumps(cti.IOCStore(_cfg()).stats(), indent=2, ensure_ascii=False))


def cmd_cti_export(args):
    out = cti.IOCStore(_cfg()).export_csv(args.file)
    print(f"export CSV -> {out}")


def cmd_atomic_coverage(args):
    cfg = _cfg()
    adir = cfg.get("ATOMIC_DIR", os.environ.get("ATOMIC_DIR", "/opt/atomic-red-team/atomics"))
    cat = atomic.load_catalog(adir)
    observed = [t for t in (args.observed or "").split(",") if t.strip()]
    cov = atomic.coverage(cat, observed)
    print(json.dumps({"catalogue_techniques": len(cat), **cov}, indent=2, ensure_ascii=False))


def cmd_rules_sources(args):
    path = os.environ.get("RULE_SOURCES", os.path.join(HERE, "rule-sources.json"))
    data = json.loads(open(path, encoding="utf-8").read())
    for s in data.get("sources", []):
        ok = C["g"] + "✓" if s.get("license_ok_commercial") else C["red"] + "✗"
        en = "●" if s.get("enabled") else "○"
        print(f"  {en} {s['id']:<26} {s['type']:<6} {ok} {s['license']:<16}{C['r']} {C['dim']}{s['name']}{C['r']}")
    print(f"\n  {C['dim']}✓/✗ = licence compatible redistribution commerciale · "
          f"●/○ = activee dans rule-sync{C['r']}")


def cmd_pb_list(args):
    for p in playbooks.catalog(_cfg()):
        print(f"  {p['id']:<22} {C['b']}{p['name']}{C['r']} "
              f"{C['dim']}({p['severity']}, {p['phases']} phases, {p['steps']} etapes){C['r']}")


def cmd_pb_match(args):
    res = playbooks.match(alert_groups=args.groups, mitre_ids=args.mitre or [], cfg=_cfg())
    print(json.dumps(res, indent=2, ensure_ascii=False))


def cmd_det_list(args):
    rs = detections.rules()
    if args.tactic:
        rs = [r for r in rs if r["tactic"] == args.tactic.upper()]
    for r in rs:
        pb = "●" if playbooks.match(alert_groups=[r["rule_group"]], mitre_ids=[r["technique"]], cfg=_cfg()) else "○"
        print(f"  {pb} {r['technique']:<8} {C['dim']}{r['tactic']}{C['r']} {C['b']}{r['name']}{C['r']} "
              f"{C['dim']}[{r['severity']}] grp={r['rule_group']}{C['r']}")
    print(f"\n  {C['dim']}●/○ = playbook de reponse associe / absent{C['r']}")


def cmd_det_coverage(args):
    cov = detections.coverage(playbooks.load_all(_cfg()))
    print(f"  {C['b']}Couverture ATT&CK{C['r']} : {cov['techniques_total']} techniques · "
          f"{cov['tactics_covered']}/{cov['tactics_total']} tactiques · "
          f"{cov['techniques_with_playbook']} avec playbook · "
          f"{cov['detection_only']} detection-only\n")
    for s in cov["by_tactic"]:
        mark = C["g"] if s["techniques"] else C["red"]
        print(f"  {mark}{s['tactic']}{C['r']} {s['tactic_name']:<28} "
              f"{s['techniques']:>2} tech · {s['with_playbook']:>2} playbook")
    if cov["blind_tactics"]:
        print(f"\n  {C['y']}Angles morts (0 technique) : {', '.join(cov['blind_tactics'])}{C['r']}")


def cmd_det_enrich(args):
    doc = json.loads(sys.stdin.read()) if args.file == "-" else json.loads(open(args.file, encoding="utf-8").read())
    print(json.dumps(detections.enrich(doc, playbooks.load_all(_cfg())), indent=2, ensure_ascii=False))


def cmd_vex(args):
    raw = json.loads(open(args.input, encoding="utf-8").read()) if args.input else json.load(sys.stdin)
    if isinstance(raw, dict):
        vulns = raw.get("vulnerabilities") or raw.get("vulns") or []
        subject = raw.get("subject") or args.subject
    else:
        vulns, subject = raw, args.subject
    doc = vexgen.build_vex(vulns, subject_name=subject, tool_version=args.tool_version)
    ok, errs = vexgen.validate(doc)
    if not ok:
        print(f"{C['red']}VEX invalide:{C['r']} {errs}", file=sys.stderr)
        sys.exit(2)
    out = vexgen.to_json(doc)
    if args.out:
        open(args.out, "w", encoding="utf-8").write(out)
        print(f"VEX CycloneDX {vexgen.SPEC_VERSION} -> {args.out} "
              f"({len(doc['vulnerabilities'])} vuln, {len(doc['components'])} composant(s))")
    else:
        print(out)


def cmd_regtimer(args):
    if args.input:
        incident = json.loads(open(args.input, encoding="utf-8").read())
    else:
        incident = {"aware_at": args.aware, "severity": args.severity, "flags": {
            "manufacturer": args.manufacturer,
            "actively_exploited_vuln": args.exploited_vuln,
            "severe_incident": args.severe_incident,
            "essential_or_important_entity": args.essential_entity,
            "significant_incident": args.significant_incident,
            "personal_data_breach": args.personal_data,
            "risk_to_rights": True, "high_risk": args.high_risk,
            "financial_entity": args.financial_entity,
            "major_ict_incident": args.major_ict_incident}}
    a = regtimer.assess(incident)
    if args.notify_md:
        print(regtimer.render_notification_md(incident, a))
    elif args.json:
        out = dict(a)
        out["prefill"] = regtimer.prefill(incident, a)
        out["notification_md"] = regtimer.render_notification_md(incident, a)
        print(json.dumps(out, indent=2, ensure_ascii=False))
    else:
        print(regtimer.render_text(a))


def cmd_pb_show(args):
    pbs = playbooks.load_all(_cfg())
    pb = pbs.get(args.id)
    if not pb:
        print(f"{C['red']}playbook inconnu: {args.id}{C['r']}", file=sys.stderr)
        sys.exit(2)
    print(playbooks.to_markdown(pb))


def build_parser():
    p = argparse.ArgumentParser(prog="sentinel-content",
                                description="SENTINEL-AGENTIC-SOC — pack de contenu")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status").set_defaults(func=cmd_status)

    c = sub.add_parser("cti"); cs = c.add_subparsers(dest="x", required=True)
    pu = cs.add_parser("pull"); pu.add_argument("feeds", nargs="*"); pu.set_defaults(func=cmd_cti_pull)
    cs.add_parser("stats").set_defaults(func=cmd_cti_stats)
    ex = cs.add_parser("export"); ex.add_argument("file"); ex.set_defaults(func=cmd_cti_export)

    a = sub.add_parser("atomic"); as_ = a.add_subparsers(dest="x", required=True)
    co = as_.add_parser("coverage"); co.add_argument("--observed", default=""); co.set_defaults(func=cmd_atomic_coverage)

    r = sub.add_parser("rules"); rs = r.add_subparsers(dest="x", required=True)
    rs.add_parser("sources").set_defaults(func=cmd_rules_sources)

    vx = sub.add_parser("vex", help="genere un VEX CycloneDX 1.5 depuis un inventaire de vulns")
    vx.add_argument("--input", help="fichier JSON (liste de vulns ou {subject,vulnerabilities})")
    vx.add_argument("--subject", default="SENTINEL-AGENTIC-SOC deployment")
    vx.add_argument("--tool-version", default=None)
    vx.add_argument("--out", help="fichier de sortie (sinon stdout)")
    vx.set_defaults(func=cmd_vex)

    rt = sub.add_parser("regtimer", help="échéances de notification UE (CRA/NIS2/RGPD) pour un incident")
    rt.add_argument("--input", help="incident JSON (sinon flags ci-dessous)")
    rt.add_argument("--aware", help="instant de connaissance (ISO, ex: 2026-12-13T03:40:00Z)")
    rt.add_argument("--severity", default="high")
    rt.add_argument("--manufacturer", action="store_true", help="fabricant d'un produit avec éléments numériques (CRA)")
    rt.add_argument("--exploited-vuln", action="store_true", help="vulnérabilité activement exploitée (CRA art. 14)")
    rt.add_argument("--severe-incident", action="store_true", help="incident grave (CRA art. 14)")
    rt.add_argument("--essential-entity", action="store_true", help="entité essentielle/importante (NIS2)")
    rt.add_argument("--significant-incident", action="store_true", help="incident significatif (NIS2 art. 23)")
    rt.add_argument("--personal-data", action="store_true", help="violation de données personnelles (RGPD art. 33)")
    rt.add_argument("--high-risk", action="store_true", help="risque élevé pour les personnes (RGPD art. 34)")
    rt.add_argument("--financial-entity", action="store_true", help="entité financière (DORA)")
    rt.add_argument("--major-ict-incident", action="store_true", help="incident TIC majeur (DORA art. 19)")
    rt.add_argument("--notify-md", action="store_true", help="exporte le dossier de notification (Markdown)")
    rt.add_argument("--json", action="store_true")
    rt.set_defaults(func=cmd_regtimer)

    pb = sub.add_parser("playbooks"); ps = pb.add_subparsers(dest="x", required=True)
    ps.add_parser("list").set_defaults(func=cmd_pb_list)
    pm = ps.add_parser("match"); pm.add_argument("groups", nargs="*"); pm.add_argument("--mitre", nargs="*"); pm.set_defaults(func=cmd_pb_match)
    psh = ps.add_parser("show"); psh.add_argument("id"); psh.set_defaults(func=cmd_pb_show)

    dt = sub.add_parser("detections", help="bibliotheque de detection ATT&CK (catalogue, couverture, enrichissement)")
    ds = dt.add_subparsers(dest="x", required=True)
    dl = ds.add_parser("list"); dl.add_argument("--tactic", default=""); dl.set_defaults(func=cmd_det_list)
    ds.add_parser("coverage").set_defaults(func=cmd_det_coverage)
    de = ds.add_parser("enrich", help="enrichit une enveloppe OCSF-lite (fichier JSON ou - pour stdin)")
    de.add_argument("file"); de.set_defaults(func=cmd_det_enrich)
    return p


def main():
    args = build_parser().parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
