#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · pont d'ingestion (Couche 0).

Lit en continu le journal d'alertes Wazuh (alerts.json, une alerte JSON par
ligne), normalise chaque alerte en OCSF-lite, et la publie sur le bus semantique
dans le topic cloisonne 'events.<tenant>'. Une alerte illisible ou non
normalisable est routee vers la DLQ 'events.ingest.dlq' — jamais perdue, jamais
bloquante.

Idempotence : la position de lecture (inode + offset octet) est persistee ; au
redemarrage, on reprend exactement ou on s'etait arrete. Une rotation de fichier
(inode different ou fichier tronque) est detectee et on repart du debut du
nouveau fichier.

Usage :
  sentinel_bus_bridge.py --once          # draine ce qui est disponible puis sort
  sentinel_bus_bridge.py --run           # boucle (service systemd)
Config via variables d'environnement (ou /etc/sentinel-soc/scale.env) :
  BUS_DIR, ALERTS_JSON (defaut /var/ossec/logs/alerts/alerts.json),
  BRIDGE_STATE (defaut <BUS_DIR>/bridge.state), BRIDGE_TOPIC (defaut 'events'),
  BRIDGE_POLL_S (defaut 2), BRIDGE_BATCH (defaut 500).
"""
import argparse
import json
import logging
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, "/opt/sentinel-soc/scale")
import sentinel_bus  # noqa: E402
import sentinel_ocsf  # noqa: E402

LOG = logging.getLogger("sentinel-bus-bridge")
DLQ_TOPIC = "events.ingest.dlq"


def _cfg():
    return {
        "BUS_DIR": os.environ.get("BUS_DIR", "/var/lib/sentinel-soc/scale/bus"),
        "BUS_BACKEND": os.environ.get("BUS_BACKEND", "file"),
        "BUS_SEGMENT_BYTES": os.environ.get("BUS_SEGMENT_BYTES", 8 * 1024 * 1024),
        "BUS_FSYNC": os.environ.get("BUS_FSYNC", "false"),
        "BUS_KAFKA_BROKERS": os.environ.get("BUS_KAFKA_BROKERS", ""),
    }


class Bridge:
    def __init__(self):
        cfg = _cfg()
        self.bus = sentinel_bus.Bus(cfg=cfg)
        self.alerts = Path(os.environ.get(
            "ALERTS_JSON", "/var/ossec/logs/alerts/alerts.json"))
        self.topic = os.environ.get("BRIDGE_TOPIC", "events")
        self.state_path = Path(os.environ.get(
            "BRIDGE_STATE", str(Path(cfg["BUS_DIR"]) / "bridge.state")))
        self.batch = int(os.environ.get("BRIDGE_BATCH", 500))
        self.poll_s = float(os.environ.get("BRIDGE_POLL_S", 2))
        self._state = self._load_state()

    # --------------------------------------------------------------- state
    def _load_state(self):
        try:
            return json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"inode": None, "offset": 0}

    def _save_state(self):
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.state_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self._state), encoding="utf-8")
            os.replace(tmp, self.state_path)
        except OSError as exc:
            LOG.error("etat non persiste: %s", exc)

    # --------------------------------------------------------------- drain
    def drain_once(self):
        """Lit les nouvelles lignes disponibles, publie, met a jour l'etat.
        Retourne (publies, dlq)."""
        if not self.alerts.is_file():
            LOG.debug("alerts.json absent: %s", self.alerts)
            return (0, 0)
        try:
            st = self.alerts.stat()
        except OSError:
            return (0, 0)
        inode = st.st_ino
        # rotation / troncature -> repartir du debut du fichier courant
        if self._state.get("inode") != inode or st.st_size < self._state.get("offset", 0):
            LOG.info("rotation detectee (inode %s->%s) — reprise au debut",
                     self._state.get("inode"), inode)
            self._state = {"inode": inode, "offset": 0}
        published = dlq = 0
        with open(self.alerts, "r", encoding="utf-8", errors="replace") as fh:
            fh.seek(self._state["offset"])
            for _ in range(self.batch):
                line = fh.readline()
                if not line:
                    break
                if not line.endswith("\n"):
                    # ligne partielle (ecriture en cours) : ne pas consommer
                    break
                self._state["offset"] = fh.tell()
                s = line.strip()
                if not s:
                    continue
                try:
                    alert = json.loads(s)
                    env = sentinel_ocsf.normalize(alert)
                    self.bus.publish(self.topic, env, tenant=env.get("tenant"),
                                     key=env.get("finding", {}).get("rule_id"))
                    published += 1
                except (ValueError, sentinel_bus.BusError) as exc:
                    self._dead_letter(s, exc)
                    dlq += 1
        self._save_state()
        if published or dlq:
            LOG.info("draine: %d publie(s), %d DLQ", published, dlq)
        return (published, dlq)

    def _dead_letter(self, raw_line, error):
        try:
            self.bus.backend.publish(DLQ_TOPIC, {
                "error": str(error)[:500], "raw_line": raw_line[:4000],
                "ts": int(time.time() * 1000)})
        except sentinel_bus.BusError as exc:
            LOG.error("DLQ echouee: %s", exc)

    # --------------------------------------------------------------- loop
    def run(self):
        LOG.info("pont demarre: %s -> topic '%s.<tenant>' (backend=%s)",
                 self.alerts, self.topic, self.bus.backend_name)
        while True:
            try:
                self.drain_once()
            except Exception as exc:  # un pont ne doit jamais mourir sur une alerte
                LOG.error("erreur de drainage: %s", exc)
            time.sleep(self.poll_s)


def main():
    logging.basicConfig(
        level=os.environ.get("SENTINEL_LOG_LEVEL", "INFO"),
        format="%(levelname)s %(name)s: %(message)s")
    ap = argparse.ArgumentParser(description="Pont d'ingestion Wazuh -> bus semantique")
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--once", action="store_true", help="draine une fois puis sort")
    g.add_argument("--run", action="store_true", help="boucle en continu (service)")
    args = ap.parse_args()
    bridge = Bridge()
    if args.run:
        bridge.run()
    else:
        pub, dlq = bridge.drain_once()
        print(json.dumps({"published": pub, "dlq": dlq,
                          "offset": bridge._state["offset"]}))


if __name__ == "__main__":
    main()
