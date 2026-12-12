#!/usr/bin/env python3
"""Tests de non-regression du pipeline du Copilot SOC.

Garantit — sans LLM ni indexeur reels — que la chaine que le Copilot execute a
chaque prompt (plan -> requete -> recherche -> reponse) :
  1. renvoie TOUJOURS les evenements du SIEM quand il y en a (meme si le modele
     local echoue ou renvoie du JSON invalide, meme si le mapping d'index est
     degrade) ;
  2. applique TOUJOURS le filtre tenant force cote serveur (isolation MSSP) ;
  3. produit une reponse non vide (IA si dispo, repli deterministe sinon).

Le module partage `sentinelai` est extrait de l'installateur (source unique de
verite) puis importe. Aucun service requis. Lancer :
    python3 -m unittest tests/test_copilot_pipeline.py -v
"""
import importlib.util
import json
import os
import re
import tempfile
import unittest
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INSTALLER = os.path.join(ROOT, "install", "sentinel-agentic-soc-install.sh")


def _load_sentinelai():
    src = open(INSTALLER, encoding="utf-8").read()
    m = re.search(
        r'cat >"\$[^"]*?/sentinelai\.py" <<\'SENTINEL_EMBED_EOF\'\n(.*?)\nSENTINEL_EMBED_EOF',
        src, re.S)
    if not m:
        raise RuntimeError("module sentinelai introuvable dans l'installateur")
    d = tempfile.mkdtemp()
    path = os.path.join(d, "sentinelai.py")
    open(path, "w", encoding="utf-8").write(m.group(1))
    spec = importlib.util.spec_from_file_location("sentinelai", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


s = _load_sentinelai()

CORPUS = [
    {"timestamp": "2026-12-12T03:14:00.000+0100",
     "rule": {"id": "100901", "level": 12, "description": "Brute force SSH",
              "groups": ["authentication_failed", "sshd"],
              "mitre": {"id": ["T1110"], "tactic": ["Credential Access"]}},
     "agent": {"id": "003", "name": "srv-web-01", "ip": "10.0.0.7"},
     "data": {"srcip": "203.0.113.9", "srcuser": "root", "sentinel_tenant": "defense"}},
    {"timestamp": "2026-12-12T03:40:00.000+0100",
     "rule": {"id": "100950", "level": 15, "description": "Exfiltration suspecte",
              "groups": ["sentinel_ai"], "mitre": {"id": ["T1041"]}},
     "agent": {"id": "004", "name": "db-prod"},
     "data": {"srcuser": "svc_backup", "sentinel_tenant": "defense"}},
    {"timestamp": "2026-12-12T01:00:00.000+0100",
     "rule": {"id": "23504", "level": 10, "description": "CVE critique (xz-utils)",
              "groups": ["vulnerability-detector"]},
     "agent": {"id": "004", "name": "db-prod"},
     "data": {"vulnerability": {"cve": "CVE-2024-3094", "severity": "Critical",
                                "package": {"name": "xz-utils"}},
              "sentinel_tenant": "defense"}},
]


def _getf(doc, field):
    cur = doc
    for p in field.split("."):
        cur = cur.get(p) if isinstance(cur, dict) else None
    return cur


def _match(rec, body):
    bq = body["query"]["bool"]
    for c in bq.get("filter", []):
        k = next(iter(c))
        v = c[k]
        if k == "range":
            f = next(iter(v))
            if f == "timestamp":
                continue
            got = _getf(rec, f)
            if got is None:
                return False
            if "gte" in v[f] and not got >= v[f]["gte"]:
                return False
            if "lte" in v[f] and not got <= v[f]["lte"]:
                return False
        elif k == "term":
            f = next(iter(v))
            if _getf(rec, f) != v[f]:
                return False
        elif k == "terms":
            f = next(iter(v))
            got = _getf(rec, f)
            if isinstance(got, list):
                if not set(got) & set(v[f]):
                    return False
            elif got not in v[f]:
                return False
        elif k == "exists":
            if _getf(rec, v["field"]) in (None, ""):
                return False
        elif k in ("match", "simple_query_string"):
            needle = (v.get("query") or next(iter(v.values()))).lower()
            if needle not in json.dumps(rec, ensure_ascii=False).lower():
                return False
    return True


class MockIndexer:
    def search(self, index, body):
        hits = [r for r in CORPUS if _match(r, body)]
        resp = {"hits": {"total": {"value": len(hits)},
                         "hits": [{"_source": h} for h in hits[:body.get("size", 20)]]}}
        aggs = {}
        for name, a in (body.get("aggs") or {}).items():
            field = a["terms"]["field"]
            c = Counter()
            for h in hits:
                val = _getf(h, field)
                if val is not None:
                    c[val] += 1
            aggs[name] = {"buckets": [{"key": k, "doc_count": v} for k, v in c.most_common()]}
        if aggs:
            resp["aggregations"] = aggs
        return resp


class GoodLLM:
    def chat_json(self, system, user, max_tokens=600):
        q = user.lower()
        plan = {"time_range": "now-24h", "filters": [],
                "aggregations": [{"field": "agent.name", "size": 5}], "size": 20}
        if "critique" in q:
            plan["filters"].append({"field": "rule.level", "op": "range", "value": {"gte": 12}})
        if "ssh" in q or "echou" in q or "échou" in q or "connex" in q:
            plan["filters"].append({"field": "rule.groups", "op": "term",
                                    "value": ["authentication_failed", "sshd"]})
        if "cve" in q or "vuln" in q:
            plan["filters"].append({"field": "data.vulnerability.cve", "op": "exists"})
        return plan

    def chat(self, system, user, max_tokens=900, json_mode=False):
        d = json.loads(user) if user.strip().startswith("{") else {}
        tot = (d.get("results") or {}).get("total", "?")
        return f"**Réponse.** {tot} événement(s).\n- point clé\n- action recommandée"


class DownLLM:
    def chat_json(self, *a, **k):
        raise s.LLMError("offline")

    def chat(self, *a, **k):
        raise s.LLMError("offline")


class BadJsonLLM:
    def chat_json(self, *a, **k):
        raise s.LLMError("not json")

    def chat(self, system, user, max_tokens=900, json_mode=False):
        return "**Réponse.** Analyse des résultats.\n- élément\n- action"


FORCED = [{"term": {"data.sentinel_tenant": "defense"}}]


def _run(llm, q, forced=FORCED):
    """Rejoue exactement la sequence de Handler.chat() du Copilot."""
    idx = MockIndexer()
    plan, query, results, fb = s.plan_and_search(s.Config(), llm, q, forced, idx)
    try:
        sysx, userx = s.answer_prompts(s.Config(), q, plan, results)
        ans = llm.chat(sysx, userx, max_tokens=1100)
        if not ans.strip():
            raise s.LLMError("empty")
        degraded = False
    except s.LLMError:
        ans = s.fallback_answer(q, results)
        degraded = True
    return plan, query, results, fb, degraded, ans


class TestCopilotPipeline(unittest.TestCase):

    def _assert_forced(self, query):
        self.assertIn('"data.sentinel_tenant": "defense"', json.dumps(query),
                      "le filtre tenant force doit TOUJOURS etre present")

    def test_competent_llm_grounded_answers(self):
        for q in ["Montre les alertes critiques", "connexions SSH échouées",
                  "vulnérabilités CVE ouvertes"]:
            plan, query, results, fb, deg, ans = _run(GoodLLM(), q)
            self._assert_forced(query)
            self.assertGreater(results["total"], 0, f"aucun hit pour {q!r}")
            self.assertFalse(deg)
            self.assertTrue(ans.strip())

    def test_llm_down_still_returns_events(self):
        for q in ["alertes critiques", "connexions échouées"]:
            plan, query, results, fb, deg, ans = _run(DownLLM(), q)
            self._assert_forced(query)
            self.assertGreater(results["total"], 0)
            self.assertTrue(fb, "le planificateur heuristique doit prendre le relais")
            self.assertTrue(deg, "la reponse de repli deterministe doit etre utilisee")
            self.assertIn("evenement", ans.lower())

    def test_invalid_planner_json_recovers(self):
        plan, query, results, fb, deg, ans = _run(BadJsonLLM(), "connexions SSH échouées")
        self._assert_forced(query)
        self.assertGreater(results["total"], 0)
        self.assertTrue(fb)
        self.assertTrue(ans.strip())

    def test_tenant_isolation_no_leak(self):
        idx = MockIndexer()
        _, query, results, _ = s.plan_and_search(
            s.Config(), GoodLLM(), "alertes critiques",
            [{"term": {"data.sentinel_tenant": "autre"}}], idx)
        self.assertEqual(results["total"], 0,
                         "fuite inter-tenant : un tenant ne doit voir que ses donnees")

    def test_aggregation_crash_is_self_healed(self):
        """Mapping casse : la 1re recherche (avec aggs) plante, le repli sans aggs
        doit renvoyer les evenements malgre tout."""
        class FlakyIndexer(MockIndexer):
            def __init__(self):
                self.n = 0

            def search(self, index, body):
                self.n += 1
                if "aggs" in body and self.n == 1:
                    raise s.IndexerError("search failed (400): fielddata illegal_argument")
                return super().search(index, body)
        flaky = FlakyIndexer()
        q = s.build_query(s.heuristic_plan("connexions SSH échouées"), forced_filters=FORCED)
        res = s.compact_results(s.search_resilient(flaky, "wazuh-alerts-*", q))
        self.assertGreater(res["total"], 0)
        self.assertGreaterEqual(flaky.n, 2, "un second essai sans aggs doit avoir lieu")


if __name__ == "__main__":
    unittest.main(verbosity=2)
