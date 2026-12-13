#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · Couche 0 : bus semantique.

Un bus d'evenements durable, stdlib-only, concu pour tourner tel quel sur la VM
mono-noeud (backend fichier, aucun Kafka requis) tout en offrant un chemin de
montee en charge vers Kafka/Redpanda sans changer le code applicatif.

Garanties du backend fichier (FileBackend) :
  - journaux append-only segmentes (segments JSONL nommes par offset de debut) ;
  - offsets monotones par topic, routage par tenant via la convention de nommage
    "<base>.<tenant>" ;
  - groupes de consommateurs avec offsets commités sur disque (reprise exacte) ;
  - DLQ : les messages empoisonnes sont routes vers "<topic>.dlq" avec le motif
    d'erreur, sans jamais bloquer le flux ;
  - replay : rejeu par plage de temps, par offset, ou depuis la DLQ, vers un
    topic de destination ou un callback ;
  - retention : compaction par age ou par nombre de segments.

Securite / robustesse :
  - verrou inter-processus via fcntl.flock sur un fichier .lock par topic ;
  - fsync optionnel (BUS_FSYNC) pour la durabilite stricte ;
  - un message illisible en lecture est ignore, jamais fatal.

Le format d'un enregistrement stocke est une ligne JSON :
  {"o": <offset>, "t": <epoch_ms>, "k": <key|null>, "v": <valeur>}
"""
import errno
import glob
import json
import os
import threading
import time
from pathlib import Path

try:  # fcntl n'existe pas sous Windows ; le bus cible Linux (la VM SOC).
    import fcntl
    _HAVE_FLOCK = True
except ImportError:  # pragma: no cover
    _HAVE_FLOCK = False

SEG_FMT = "%012d.jsonl"
_TOPIC_RE_OK = set("abcdefghijklmnopqrstuvwxyz0123456789._-")


def valid_topic(name):
    return (isinstance(name, str) and 1 <= len(name) <= 128
            and set(name) <= _TOPIC_RE_OK and ".." not in name
            and not name.startswith((".", "/")))


# charset d'un SEGMENT de tenant : pas de point (le point separe base.tenant),
# pas de / : garantit que topic_for produit toujours un topic valide, meme pour
# une valeur de tenant hostile venue d'une alerte (data.sentinel_tenant).
_TENANT_OK = set("abcdefghijklmnopqrstuvwxyz0123456789_-")


def topic_for(base, tenant):
    """Nom de topic cloisonne par tenant : 'events' + 'defense' -> 'events.defense'.
    Le segment tenant est assaini (pas de '.', pas de '/') pour que le resultat
    soit toujours un topic valide et non traversable."""
    tenant = (tenant or "default").strip().lower() or "default"
    tenant = "".join(c for c in tenant if c in _TENANT_OK) or "default"
    return f"{base}.{tenant}"


class BusError(Exception):
    pass


class _FileLock:
    """Verrou inter-processus best-effort (flock). No-op si fcntl absent."""

    def __init__(self, path):
        self.path = str(path)
        self._fh = None

    def __enter__(self):
        self._fh = open(self.path, "a+")
        if _HAVE_FLOCK:
            fcntl.flock(self._fh.fileno(), fcntl.LOCK_EX)
        return self

    def __exit__(self, *exc):
        try:
            if _HAVE_FLOCK and self._fh:
                fcntl.flock(self._fh.fileno(), fcntl.LOCK_UN)
        finally:
            if self._fh:
                self._fh.close()
                self._fh = None


class FileBackend:
    """Backend durable sur disque — le defaut mono-VM, sans dependance externe."""

    def __init__(self, root, segment_bytes=8 * 1024 * 1024, fsync=False):
        self.root = Path(root)
        self.segment_bytes = int(segment_bytes)
        self.fsync = bool(fsync)
        self._locks = {}
        self._guard = threading.Lock()
        (self.root / "topics").mkdir(parents=True, exist_ok=True)
        (self.root / "consumers").mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------- internals
    def _topic_dir(self, topic):
        d = self.root / "topics" / topic
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _lock(self, topic):
        with self._guard:
            lk = self._locks.get(topic)
            if lk is None:
                lk = _FileLock(self._topic_dir(topic) / ".lock")
                self._locks[topic] = lk
            return lk

    def _segments(self, topic):
        d = self.root / "topics" / topic
        if not d.is_dir():
            return []
        segs = sorted(glob.glob(str(d / "*.jsonl")))
        return segs

    def _seg_start(self, path):
        return int(os.path.basename(path).split(".")[0])

    def _meta_path(self, topic):
        return self._topic_dir(topic) / "meta.json"

    def _read_meta(self, topic):
        try:
            return json.loads(self._meta_path(topic).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"head": 0}

    def _write_meta(self, topic, meta):
        tmp = self._meta_path(topic).with_suffix(".tmp")
        tmp.write_text(json.dumps(meta), encoding="utf-8")
        os.replace(tmp, self._meta_path(topic))

    # ------------------------------------------------------------- publish
    def publish(self, topic, value, key=None, ts_ms=None):
        if not valid_topic(topic):
            raise BusError(f"nom de topic invalide: {topic!r}")
        with self._lock(topic):
            meta = self._read_meta(topic)
            head = int(meta.get("head", 0))
            segs = self._segments(topic)
            active = segs[-1] if segs else None
            if active is None or os.path.getsize(active) >= self.segment_bytes:
                active = str(self._topic_dir(topic) / (SEG_FMT % head))
            rec = {"o": head, "t": int(ts_ms if ts_ms is not None else time.time() * 1000),
                   "k": key, "v": value}
            line = json.dumps(rec, ensure_ascii=False) + "\n"
            with open(active, "a", encoding="utf-8") as fh:
                fh.write(line)
                if self.fsync:
                    fh.flush()
                    os.fsync(fh.fileno())
            meta["head"] = head + 1
            self._write_meta(topic, meta)
            return head

    def head(self, topic):
        return int(self._read_meta(topic).get("head", 0))

    # ------------------------------------------------------------- read
    def read(self, topic, from_offset=0, max_records=500):
        """Retourne [(offset, record_dict), ...] a partir de from_offset (inclus)."""
        out = []
        for seg in self._segments(topic):
            start = self._seg_start(seg)
            # on peut sauter un segment entierement anterieur a from_offset,
            # mais seulement si le segment suivant commence apres from_offset.
            try:
                with open(seg, "r", encoding="utf-8") as fh:
                    for line in fh:
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            rec = json.loads(line)
                        except ValueError:
                            continue
                        o = rec.get("o")
                        if not isinstance(o, int) or o < from_offset:
                            continue
                        out.append((o, rec))
                        if len(out) >= max_records:
                            return out
            except OSError:
                continue
            _ = start
        return out

    def iter_records(self, topic, from_offset=0, until_ms=None):
        for seg in self._segments(topic):
            try:
                with open(seg, "r", encoding="utf-8") as fh:
                    for line in fh:
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            rec = json.loads(line)
                        except ValueError:
                            continue
                        if not isinstance(rec.get("o"), int) or rec["o"] < from_offset:
                            continue
                        if until_ms is not None and rec.get("t", 0) > until_ms:
                            return
                        yield rec
            except OSError:
                continue

    # ------------------------------------------------------------- retention
    def compact(self, topic, keep_segments=None, max_age_s=None):
        """Supprime les segments anciens. Conserve toujours le segment actif."""
        removed = 0
        segs = self._segments(topic)
        if len(segs) <= 1:
            return 0
        protected = {segs[-1]}  # segment actif
        with self._lock(topic):
            if keep_segments is not None and len(segs) > keep_segments:
                for seg in segs[:-keep_segments]:
                    if seg not in protected:
                        try:
                            os.remove(seg)
                            removed += 1
                        except OSError:
                            pass
            if max_age_s is not None:
                cutoff = time.time() - max_age_s
                for seg in self._segments(topic)[:-1]:
                    try:
                        if os.path.getmtime(seg) < cutoff:
                            os.remove(seg)
                            removed += 1
                    except OSError:
                        pass
        return removed

    def topics(self):
        d = self.root / "topics"
        if not d.is_dir():
            return []
        return sorted(p.name for p in d.iterdir() if p.is_dir())

    def size_bytes(self, topic):
        return sum(os.path.getsize(s) for s in self._segments(topic)
                   if os.path.exists(s))


class Consumer:
    """Consommateur a offset commite sur disque (reprise exacte apres redemarrage)."""

    def __init__(self, backend, group, topic):
        if not valid_topic(topic):
            raise BusError(f"nom de topic invalide: {topic!r}")
        self.backend = backend
        self.group = "".join(c for c in str(group) if c in _TOPIC_RE_OK) or "default"
        self.topic = topic
        self._off_file = (backend.root / "consumers" / self.group)
        self._off_file.mkdir(parents=True, exist_ok=True)
        self._off_file = self._off_file / f"{topic}.offset"

    def committed(self):
        try:
            return int(self._off_file.read_text(encoding="utf-8").strip())
        except (OSError, ValueError):
            return 0

    def commit(self, offset):
        tmp = self._off_file.with_suffix(".tmp")
        tmp.write_text(str(int(offset)), encoding="utf-8")
        os.replace(tmp, self._off_file)

    def poll(self, max_records=200):
        start = self.committed()
        return self.backend.read(self.topic, from_offset=start, max_records=max_records)

    def lag(self):
        return max(0, self.backend.head(self.topic) - self.committed())


class Bus:
    """Façade de haut niveau : publish/consume + DLQ + replay + stats."""

    DLQ_SUFFIX = ".dlq"

    def __init__(self, cfg=None, root=None):
        cfg = cfg or {}
        self.root = Path(root or cfg.get("BUS_DIR", "/var/lib/sentinel-soc/scale/bus"))
        seg = int(cfg.get("BUS_SEGMENT_BYTES", 8 * 1024 * 1024))
        fsync = str(cfg.get("BUS_FSYNC", "false")).lower() in ("1", "true", "yes", "on")
        backend = str(cfg.get("BUS_BACKEND", "file")).lower()
        if backend in ("file", "", "none"):
            self.backend = FileBackend(self.root, segment_bytes=seg, fsync=fsync)
            self.backend_name = "file"
        elif backend in ("kafka", "redpanda"):
            self.backend = make_kafka_backend(cfg)   # import-guarded
            self.backend_name = backend
        else:
            raise BusError(f"backend de bus inconnu: {backend!r}")

    # ------------------------------------------------------------- produce
    def publish(self, topic, value, key=None, tenant=None):
        if tenant is not None:
            topic = topic_for(topic, tenant)
        return self.backend.publish(topic, value, key=key)

    def dead_letter(self, topic, value, error, key=None):
        """Route un message vers la DLQ du topic avec le motif d'erreur."""
        dlq = topic + self.DLQ_SUFFIX
        envelope = {"error": str(error)[:500], "original": value,
                    "src_topic": topic, "ts": int(time.time() * 1000)}
        return self.backend.publish(dlq, envelope, key=key)

    # ------------------------------------------------------------- consume
    def consumer(self, group, topic, tenant=None):
        if tenant is not None:
            topic = topic_for(topic, tenant)
        return Consumer(self.backend, group, topic)

    # ------------------------------------------------------------- replay
    def replay(self, topic, dest_topic=None, since_ms=None, until_ms=None,
               from_offset=0, callback=None, limit=1000000):
        """Rejoue les enregistrements d'un topic (ou d'une DLQ) vers dest_topic
        et/ou un callback. Retourne le nombre d'enregistrements rejoues.

        - since_ms/until_ms filtrent par horodatage (epoch ms) ;
        - from_offset borne par offset de debut ;
        - rejouer une DLQ : passer topic='<x>.dlq' ; on republie alors le champ
          'original' vers dest_topic (par defaut le topic source de la DLQ)."""
        is_dlq = topic.endswith(self.DLQ_SUFFIX)
        if dest_topic is None and is_dlq:
            dest_topic = topic[: -len(self.DLQ_SUFFIX)]
        count = 0
        for rec in self.backend.iter_records(topic, from_offset=from_offset,
                                              until_ms=until_ms):
            if since_ms is not None and rec.get("t", 0) < since_ms:
                continue
            value = rec.get("v")
            if is_dlq and isinstance(value, dict) and "original" in value:
                value = value["original"]
            if callback is not None:
                callback(rec, value)
            if dest_topic is not None:
                self.backend.publish(dest_topic, value, key=rec.get("k"))
            count += 1
            if count >= limit:
                break
        return count

    # ------------------------------------------------------------- introspection
    def stats(self, groups=None):
        groups = groups or []
        out = {"backend": self.backend_name, "root": str(self.root), "topics": []}
        for t in self.backend.topics():
            head = self.backend.head(t)
            row = {"topic": t, "head": head,
                   "bytes": self.backend.size_bytes(t),
                   "is_dlq": t.endswith(self.DLQ_SUFFIX), "lag": {}}
            for g in groups:
                try:
                    row["lag"][g] = Consumer(self.backend, g, t).lag()
                except BusError:
                    pass
            out["topics"].append(row)
        return out

    def topics(self):
        return self.backend.topics()

    def compact(self, topic, keep_segments=None, max_age_s=None):
        return self.backend.compact(topic, keep_segments=keep_segments,
                                    max_age_s=max_age_s)


def make_kafka_backend(cfg):
    """Backend Kafka/Redpanda — active uniquement si confluent-kafka est present
    ET qu'un broker est configure. N'est jamais une dependance du mode mono-VM.

    L'implementation complete est fournie dans l'edition Scale deployee avec un
    cluster ; ici on echoue proprement avec les instructions d'activation plutot
    que de degrader silencieusement l'isolation ou la durabilite."""
    try:
        import confluent_kafka  # noqa: F401
    except ImportError as exc:
        raise BusError(
            "backend 'kafka' demande mais python3-confluent-kafka est absent. "
            "Installez-le et renseignez BUS_KAFKA_BROKERS, ou gardez BUS_BACKEND=file "
            "(defaut mono-VM, sans dependance)."
        ) from exc
    brokers = cfg.get("BUS_KAFKA_BROKERS")
    if not brokers:
        raise BusError("BUS_KAFKA_BROKERS non defini pour le backend kafka.")
    raise BusError(
        "backend kafka reconnu mais non active dans cette edition : "
        "deployez l'add-on Scale 'bus-kafka' pour le brancher. "
        "Le code applicatif (producteur, consommateurs, replay) est inchange."
    )
    _ = errno  # keep import used for lints


if __name__ == "__main__":  # petite demonstration locale
    import tempfile
    d = tempfile.mkdtemp()
    bus = Bus(root=d)
    for i in range(5):
        bus.publish("events", {"n": i}, tenant="demo")
    c = bus.consumer("g1", "events", tenant="demo")
    got = c.poll()
    print("poll:", [r[1]["v"]["n"] for r in got])
    c.commit(got[-1][0] + 1)
    print("lag:", c.lag())
    bus.dead_letter(topic_for("events", "demo"), {"bad": True}, "parse error")
    n = bus.replay(topic_for("events", "demo") + ".dlq", dest_topic="events.demo.retry")
    print("replayed from dlq:", n)
    print("stats:", json.dumps(bus.stats(groups=["g1"]), indent=2))
