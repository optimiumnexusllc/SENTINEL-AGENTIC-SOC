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

Un second motif, inter-tactique, derive `T1041` (exfiltration via canal C2) : un gros
volume sortant n'est pas, SEUL, une exfiltration (une sauvegarde l'est aussi). On ne
l'affirme que lorsque la fenetre prouve, sur le MEME hote, un acces prealable (compte
valide T1078 ou acces initial TA0001) ET un volume sortant cumule au-dela du seuil.

Un troisieme motif derive `T1486` (rancongiciel) : le chiffrement de masse se signale
par de NOMBREUX fichiers DISTINCTS modifies par un meme hote en peu de temps. Un fichier
seul ne prouve rien ; seul le compte de fichiers distincts au-dela du seuil fait foi.

Un quatrieme motif derive `T1490` (inhibition de la restauration) : la suppression de
clichés (Volume Shadow Copies) et sauvegardes, precurseur de rancongiciel. Seules les
commandes DESTRUCTRICES connues declenchent (un `vssadmin list shadows` legitime, non).

Un cinquieme motif, chaine persistance->escalade, correle une CREATION/manipulation de
compte (T1136/T1098) PUIS une ELEVATION (T1068/T1548) sur le MEME compte : un compte
fraichement cree qui obtient aussitot des privileges (schema de porte derobee admin).

Un sixieme motif derive `T1021` (deplacement lateral) : un meme compte qui ouvre des
sessions distantes (RDP/SSH/SMB) vers de NOMBREUX hotes DISTINCTS en peu de temps. Une
connexion isolee est normale ; seul l'eventail d'hotes distincts au-dela du seuil fait foi.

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

# Correlation d'exfiltration : un gros volume sortant n'est pas, SEUL, une exfiltration
# (une sauvegarde legitime en est un aussi). On ne derive T1041 que lorsque la fenetre
# prouve les DEUX : un acces prealable (compte valide T1078 ou acces initial TA0001) sur
# le meme hote ET un volume sortant cumule au-dela du seuil. Sinon : silence honnete.
NETWORK_FAMILY = "network"
ACCESS_TECHNIQUE = "T1078"          # compte valide / succes d'auth
INITIAL_ACCESS_TACTIC = "TA0001"    # acces initial (exploitation d'appli exposee, etc.)
EXFIL_WINDOW_SECONDS = 600          # exfiltration plus lente que le brute force
EXFIL_MIN_BYTES = 5_000_000         # volume sortant cumule minimal pour une affirmation
BYTES_PER_MB = 1_000_000
ACCESS = "access"
EGRESS = "egress"
_EXFIL = ("T1041", "TA0010", "critical", "exfiltration")
# Champs d'octets sortants reconnus dans l'evenement d'origine (env["raw"]).
_EGRESS_BYTE_KEYS = ("bytes_out", "bytes_sent", "out_bytes", "tx_bytes", "egress_bytes")
_OUTBOUND_DIRECTIONS = ("out", "outbound", "egress", "tx")

# Correlation rancongiciel : le chiffrement de masse laisse une signature comportementale
# nette -- de NOMBREUX fichiers DISTINCTS modifies/chiffres/renommes par le meme hote en
# peu de temps. Un seul fichier modifie n'est rien ; c'est le volume de fichiers distincts
# qui fait la preuve. On ne derive T1486 que des evenements fichier portant une action de
# changement ET un chemin, au-dela d'un seuil de fichiers distincts dans la fenetre.
FILE_FAMILY = "file"
RANSOMWARE_WINDOW_SECONDS = 120
RANSOMWARE_MIN_FILES = 50           # nombre de fichiers distincts touches dans la fenetre
_RANSOMWARE = ("T1486", "TA0040", "critical", "chiffrement de masse")
# Actions (dans env["raw"]) qui denotent une MODIFICATION de fichier.
_FILE_CHANGE_ACTIONS = (
    "modified", "modify", "encrypted", "encrypt", "renamed", "rename",
    "changed", "written", "write", "deleted", "delete",
)
_FILE_ACTION_KEYS = ("action", "event", "event_type", "operation")
_FILE_PATH_FIELDS = ("file", "path", "filepath", "filename")

# Inhibition de la restauration (T1490) : precurseur de rancongiciel ou l'accompagnant --
# l'attaquant supprime les clichés (Volume Shadow Copies) et sauvegardes pour empecher le
# retour arriere. On ne declenche que sur les phrases DESTRUCTRICES connues (un simple
# `vssadmin list shadows`, legitime, ne matche pas) : la preuve est la ligne de commande.
RESTORATION_INHIBITION_WINDOW_SECONDS = 60   # anti-flood par hote
_RESTORE_INHIBIT = ("T1490", "TA0040", "critical", "inhibition de restauration")
_INHIBIT_COMMANDS = (
    # Phrases destructrices : le coeur de l'action, independamment du binaire (vssadmin.exe,
    # vssadmin, powershell -> wmic...). Un inventaire (`list shadows`) ne contient aucune.
    "delete shadows", "resize shadowstorage",
    "shadowcopy delete",
    "wbadmin delete catalog", "wbadmin delete systemstatebackup", "wbadmin delete backup",
    "recoveryenabled no", "bootstatuspolicy ignoreallfailures",
    "delete catalog -quiet", "diskshadow",
)
# Cles ou peut se trouver la ligne de commande dans l'evenement d'origine.
_COMMAND_KEYS = ("command", "commandline", "command_line", "cmdline", "process_command_line")

# Chaine persistance -> escalade : un compte FRAICHEMENT cree/manipule qui obtient aussitot
# des privileges est un schema classique de porte derobee (admin fantome). On ne derive la
# chaine que lorsque la fenetre prouve, sur le MEME compte, une CREATION/manipulation
# (T1136/T1098) PUIS une ELEVATION (T1068/T1548). Chaque signal seul reste a ses regles.
PRIV_CHAIN_WINDOW_SECONDS = 1800        # 30 min : creation puis escalade rapide
ACCOUNT_CREATE_TECHNIQUES = ("T1136", "T1098")   # creation / manipulation de compte
ESCALATION_TECHNIQUES = ("T1068", "T1548")       # exploitation / abus d'elevation
ESCALATION_TACTIC = "TA0004"
CREATE = "create"
ESCALATE = "escalate"
_PRIV_CHAIN = ("TA0004", "critical", "compte cree puis elevation")
_ACCOUNT_FIELDS = ("user", "account", "email", "target_user", "username")

# Deplacement lateral : une connexion a distance isolee est normale ; un meme compte qui
# ouvre des sessions distantes (RDP/SSH/SMB) vers de NOMBREUX hotes DISTINCTS en peu de
# temps est la signature d'un mouvement lateral. On ne derive T1021 que lorsque le nombre
# d'hotes distincts atteints depasse le seuil dans la fenetre. Un seul hote, ou le meme
# hote repete, ne declenche pas.
LATERAL_TECHNIQUE = "T1021"
LATERAL_TACTIC = "TA0008"
LATERAL_WINDOW_SECONDS = 300
LATERAL_MIN_HOSTS = 3              # hotes distincts atteints dans la fenetre
_LATERAL = ("T1021", "TA0008", "high", "deplacement lateral")

# Alteration des defenses : un attaquant aveugle le SOC avant l'impact (coupe le pare-feu,
# arrete l'EDR/l'audit, efface les journaux, passe SELinux en permissif). Une action isolee
# peut relever d'une operation legitime ; on ne derive T1562 que lorsque le MEME hote cumule
# plusieurs actions DISTINCTES d'alteration dans la fenetre. Les phrases matchent le coeur de
# l'action, independamment du binaire ; deux variantes d'une meme action ne comptent qu'une
# (comptage par ETIQUETTE, pas par chaine de commande).
DEFENSE_EVASION_WINDOW_SECONDS = 300
DEFENSE_EVASION_MIN_ACTIONS = 2
_DEFENSE_EVASION = ("T1562", "TA0005", "high", "alteration des defenses")

# Rafale de reconnaissance sur hote : un operateur « mains sur le clavier » enchaine, sur un
# MEME hote, plusieurs categories DISTINCTES de commandes de decouverte (comptes, systeme,
# reseau, processus, partages/AD) dans une courte fenetre -- signature d'une reconnaissance
# locale active (TA0007), au-dela d'une commande isolee d'administration. Reconnu par phrase
# de commande ; on compte les CATEGORIES distinctes (deux commandes de la meme categorie ne
# comptent qu'une), comme pour l'alteration des defenses.
DISCOVERY_WINDOW_SECONDS = 300
DISCOVERY_MIN_ACTIONS = 3
_DISCOVERY = ("T1087", "TA0007", "medium", "reconnaissance sur hote")
_DISCOVERY_ACTIONS = (
    ("whoami", "comptes"),
    ("net user", "comptes"),
    ("net group", "comptes"),
    ("net localgroup", "comptes"),
    ("getent passwd", "comptes"),
    ("systeminfo", "systeme"),
    ("uname -a", "systeme"),
    ("hostnamectl", "systeme"),
    ("ipconfig", "reseau"),
    ("ifconfig", "reseau"),
    ("ip addr", "reseau"),
    ("route print", "reseau"),
    ("arp -a", "reseau"),
    ("netstat", "connexions"),
    ("ss -", "connexions"),
    ("tasklist", "processus"),
    ("ps aux", "processus"),
    ("ps -ef", "processus"),
    ("net view", "partages/ad"),
    ("nltest", "partages/ad"),
    ("dsquery", "partages/ad"),
)
_EVASION_ACTIONS = (
    ("ufw disable", "pare-feu ufw desactive"),
    ("netsh advfirewall set allprofiles state off", "pare-feu windows desactive"),
    ("iptables -f", "regles iptables purgees"),
    ("setenforce 0", "selinux permissif"),
    ("setenforce permissive", "selinux permissif"),
    ("systemctl stop auditd", "audit desactive"),
    ("service auditd stop", "audit desactive"),
    ("auditctl -d", "audit desactive"),
    ("systemctl stop wazuh-agent", "agent de securite arrete"),
    ("systemctl stop falcon-sensor", "agent de securite arrete"),
    ("set-mppreference -disablerealtimemonitoring", "antivirus temps-reel desactive"),
    ("wevtutil cl", "journaux windows effaces"),
    ("clear-eventlog", "journaux windows effaces"),
    ("rm -rf /var/log", "journaux systeme supprimes"),
    ("truncate -s 0 /var/log", "journaux systeme tronques"),
)

# Prise de pied : une EXECUTION suspecte (interpreteur de script, execution distante) suivie,
# sur le MEME hote, de l'etablissement d'une PERSISTANCE (tache planifiee, cle Run, service,
# cron) est la signature d'un foothold durable. On ne derive la chaine que lorsque la fenetre
# prouve, sur le meme hote, une EXECUTION (TA0002) PUIS une PERSISTANCE (TA0003). Une
# persistance seule, sans execution recente, reste silencieuse (peut etre de l'administration
# legitime). Les maillons sont reconnus par technique MITRE (robuste) ou, a defaut, commande.
FOOTHOLD_WINDOW_SECONDS = 1800
EXECUTION_TECHNIQUES = ("T1059", "T1203", "T1204")
EXECUTION_TACTIC = "TA0002"
PERSISTENCE_TECHNIQUES = ("T1547", "T1053", "T1543")   # T1547 en defaut : mappe TA0003 sans ambiguite
PERSISTENCE_TACTIC = "TA0003"
EXEC = "exec"
PERSIST = "persist"
_FOOTHOLD = ("TA0003", "high", "prise de pied (execution puis persistance)")
_EXEC_COMMANDS = (
    "powershell", "cmd /c", "cmd.exe /c", "bash -c", "sh -c", "python -c",
    "wscript", "cscript", "/dev/tcp/", "| sh", "| bash",
)
_PERSIST_COMMANDS = (
    "schtasks /create", "crontab", "systemctl enable", "reg add",
    "new-service", "sc create", "sc.exe create",
)


def _chain4(const):
    """Entree de catalogue depuis une constante (technique, tactic, severity, label)."""
    return {"technique": const[0], "tactic": const[1], "severity": const[2], "label": const[3]}


def _chain3(const, technique):
    """Entree depuis une constante (tactic, severity, label) + technique representative
    (les detecteurs a technique dynamique emettent une sous-technique variable)."""
    return {"technique": technique, "tactic": const[0], "severity": const[1], "label": const[2]}


# Inventaire PUBLIC des chaines de correlation, derive des constantes ci-dessus (source de
# verite unique, zero duplication). Exporte en JSON pour le portail ; un test verifie qu'il
# reste synchrone avec les constantes et avec le cablage de correlate_bus.
# `technique` = technique representative (affichage) ; `techniques` = ENSEMBLE COMPLET des
# techniques parentes qu'un detecteur peut emettre (pour compter honnetement les detections
# d'une chaine, pas seulement celles portant la technique representative). Les ensembles sont
# disjoints entre chaines, ce qui garantit un comptage non ambigu.
# `rule_id` = groupe de regle emis par le detecteur (cle de liaison avec les playbooks SOAR,
# dont le declencheur teste ruleGroups). Les tokens d'une chaine (rule_id + techniques)
# permettent au portail d'associer chaque chaine a son playbook de reponse, sans dérive.
CORRELATION_CHAINS = (
    {"id": "credential", "technique": PARENT_TECHNIQUE, "tactic": "TA0006",
     "severity": "high", "label": "attaque sur identifiants", "rule_id": "authentication_success",
     "techniques": (PARENT_TECHNIQUE, _COMPROMISE[0])},
    {"id": "foothold", **_chain3(_FOOTHOLD, PERSISTENCE_TECHNIQUES[0]),
     "rule_id": "persistence", "techniques": tuple(PERSISTENCE_TECHNIQUES)},
    {"id": "privilege_chain", **_chain3(_PRIV_CHAIN, ESCALATION_TECHNIQUES[0]),
     "rule_id": "privilege_escalation", "techniques": tuple(ESCALATION_TECHNIQUES)},
    {"id": "defense_evasion", **_chain4(_DEFENSE_EVASION),
     "rule_id": "defense_evasion", "techniques": (_DEFENSE_EVASION[0],)},
    {"id": "lateral_movement", **_chain4(_LATERAL),
     "rule_id": "authentication_success", "techniques": (_LATERAL[0],)},
    {"id": "exfiltration", **_chain4(_EXFIL),
     "rule_id": "network_egress", "techniques": (_EXFIL[0],)},
    {"id": "ransomware", **_chain4(_RANSOMWARE),
     "rule_id": "ransomware", "techniques": (_RANSOMWARE[0],)},
    {"id": "restoration_inhibition", **_chain4(_RESTORE_INHIBIT),
     "rule_id": "ransomware", "techniques": (_RESTORE_INHIBIT[0],)},
    {"id": "discovery", **_chain4(_DISCOVERY),
     "rule_id": "discovery", "techniques": (_DISCOVERY[0],)},
)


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


def _as_int(v):
    """Entier non negatif a partir d'un champ heterogene, 0 si inexploitable. Les
    booleens (sous-type d'int) sont rejetes : `True` n'est pas un volume d'octets."""
    if isinstance(v, bool):
        return 0
    if isinstance(v, int):
        return v
    if isinstance(v, float):
        return int(v)
    if isinstance(v, str) and v.strip().lstrip("-").isdigit():
        return int(v.strip())
    return 0


def _host_value(env):
    """Identite de l'hote source : nom d'hote ou uid, sinon observable hote, sinon IP.
    C'est la cle de jointure entre l'acces (auth) et l'egress (reseau) du meme hote."""
    dev = env.get("device") or {}
    for k in ("hostname", "uid"):
        v = dev.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
    host_obs = _obs_value(env, ("host", "hostname"))
    if host_obs not in (None, ""):
        return str(host_obs)
    ip = dev.get("ip") or _obs_value(env, ("ip",))
    return str(ip) if ip not in (None, "") else None


def _egress_bytes(env):
    """Octets SORTANTS portes par l'evenement d'origine (`raw`), 0 si aucun. Un champ
    explicite d'octets sortants fait foi ; a defaut, `bytes` ne compte que si la
    direction est explicitement sortante (jamais d'inference optimiste)."""
    raw = env.get("raw")
    if not isinstance(raw, dict):
        return 0
    for k in _EGRESS_BYTE_KEYS:
        n = _as_int(raw.get(k))
        if n > 0:
            return n
    direction = str(raw.get("direction") or raw.get("flow") or "").strip().lower()
    if direction in _OUTBOUND_DIRECTIONS:
        return max(_as_int(raw.get("bytes")), 0)
    return 0


def _exfil_signal(env):
    """(tenant, hote, ts_ms, genre, octets) si l'enveloppe est correlable pour
    l'exfiltration : un EGRESS reseau (volume sortant > 0) ou un marqueur d'ACCES
    (compte valide T1078 ou tactique d'acces initial TA0001). Sinon None."""
    if not isinstance(env, dict):
        return None
    host = _host_value(env)
    ts = env.get("time_ms")
    if host is None or ts is None:
        return None
    tenant = str(env.get("tenant") or "default")
    egress = _egress_bytes(env)
    if env.get("family") == NETWORK_FAMILY and egress > 0:
        return (tenant, host, int(ts), EGRESS, egress)
    finding = env.get("finding") or {}
    if finding.get("mitre") == ACCESS_TECHNIQUE or finding.get("tactic") == INITIAL_ACCESS_TACTIC:
        return (tenant, host, int(ts), ACCESS, 0)
    return None


def _file_action(raw):
    """Action de changement de fichier lue dans l'evenement d'origine, '' si aucune."""
    if not isinstance(raw, dict):
        return ""
    for k in _FILE_ACTION_KEYS:
        v = raw.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip().lower()
    return ""


def _file_change_signal(env):
    """(tenant, hote, ts_ms, chemin) si l'enveloppe est un evenement FICHIER denotant une
    MODIFICATION (action de changement) avec un chemin exploitable. Sinon None. C'est la
    brique du compte de fichiers distincts qui prouve un chiffrement de masse."""
    if not isinstance(env, dict) or env.get("family") != FILE_FAMILY:
        return None
    ts = env.get("time_ms")
    host = _host_value(env)
    if ts is None or host is None:
        return None
    raw = env.get("raw")
    if _file_action(raw) not in _FILE_CHANGE_ACTIONS:
        return None
    path = _obs_value(env, _FILE_PATH_FIELDS)
    if path in (None, ""):
        return None
    tenant = str(env.get("tenant") or "default")
    return (tenant, host, int(ts), str(path))


def _command_text(raw):
    """Ligne de commande de l'evenement d'origine, en minuscules, '' si aucune. Cherche
    les cles plates connues puis l'objet `process` imbrique (process.command_line)."""
    if not isinstance(raw, dict):
        return ""
    for k in _COMMAND_KEYS:
        v = raw.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip().lower()
    proc = raw.get("process")
    if isinstance(proc, dict):
        v = proc.get("command_line") or proc.get("cmdline")
        if isinstance(v, str) and v.strip():
            return v.strip().lower()
    return ""


def _inhibition_signal(env):
    """(tenant, hote, ts_ms) si l'evenement porte une commande DESTRUCTRICE de clichés /
    sauvegardes (inhibition de restauration). Sinon None. Correspondance par phrase : une
    commande d'inventaire (`vssadmin list shadows`) ne matche pas."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    host = _host_value(env)
    if ts is None or host is None:
        return None
    cmd = _command_text(env.get("raw"))
    if not cmd or not any(phrase in cmd for phrase in _INHIBIT_COMMANDS):
        return None
    tenant = str(env.get("tenant") or "default")
    return (tenant, host, int(ts))


def _evasion_signal(env):
    """(tenant, hote, ts_ms, action) si l'evenement porte une commande d'ALTERATION des
    defenses, en renvoyant l'ETIQUETTE d'action distincte (deux variantes d'une meme action
    ne comptent qu'une). Sinon None."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    host = _host_value(env)
    if ts is None or host is None:
        return None
    cmd = _command_text(env.get("raw"))
    if not cmd:
        return None
    action = next((label for phrase, label in _EVASION_ACTIONS if phrase in cmd), None)
    if action is None:
        return None
    tenant = str(env.get("tenant") or "default")
    return (tenant, host, int(ts), action)


def _discovery_signal(env):
    """(tenant, hote, ts_ms, categorie) si l'evenement porte une commande de DECOUVERTE,
    en renvoyant la CATEGORIE distincte (comptes, systeme, reseau, connexions, processus,
    partages/ad). Sinon None. Deux commandes d'une meme categorie ne comptent qu'une."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    host = _host_value(env)
    if ts is None or host is None:
        return None
    cmd = _command_text(env.get("raw"))
    if not cmd:
        return None
    category = next((label for phrase, label in _DISCOVERY_ACTIONS if phrase in cmd), None)
    if category is None:
        return None
    tenant = str(env.get("tenant") or "default")
    return (tenant, host, int(ts), category)


def _foothold_signal(env):
    """(tenant, hote, ts_ms, genre, technique) si l'enveloppe est un maillon de la chaine
    execution->persistance : PERSIST (tache/service/cle Run/cron) ou EXEC (interpreteur /
    execution distante). Reconnu par technique MITRE (robuste) ou, a defaut, par la commande.
    Sinon None. On teste PERSIST avant EXEC (un evenement de persistance prime)."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    host = _host_value(env)
    if ts is None or host is None:
        return None
    finding = env.get("finding") or {}
    mitre = finding.get("mitre")
    tactic = finding.get("tactic")
    parent = mitre.split(".")[0] if isinstance(mitre, str) else None
    cmd = _command_text(env.get("raw"))
    tenant = str(env.get("tenant") or "default")
    if parent in PERSISTENCE_TECHNIQUES or tactic == PERSISTENCE_TACTIC \
            or any(p in cmd for p in _PERSIST_COMMANDS):
        return (tenant, host, int(ts), PERSIST, parent or PERSISTENCE_TECHNIQUES[0])
    if parent in EXECUTION_TECHNIQUES or tactic == EXECUTION_TACTIC \
            or any(p in cmd for p in _EXEC_COMMANDS):
        return (tenant, host, int(ts), EXEC, parent or EXECUTION_TECHNIQUES[0])
    return None


def _account_value(env):
    """Identite du compte concerne (user/account/email/target), None si absente. C'est la
    cle de jointure entre la creation de compte et l'elevation du meme compte."""
    return _obs_value(env, _ACCOUNT_FIELDS)


def _chain_signal(env):
    """(tenant, compte, ts_ms, genre, technique) si l'enveloppe est un maillon de la chaine
    persistance->escalade : CREATE (creation/manipulation de compte) ou ESCALATE (elevation).
    Sinon None."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    account = _account_value(env)
    if ts is None or account in (None, ""):
        return None
    finding = env.get("finding") or {}
    mitre = finding.get("mitre")
    tactic = finding.get("tactic")
    tenant = str(env.get("tenant") or "default")
    if mitre in ESCALATION_TECHNIQUES or tactic == ESCALATION_TACTIC:
        return (tenant, str(account), int(ts), ESCALATE, mitre)
    if mitre in ACCOUNT_CREATE_TECHNIQUES:
        return (tenant, str(account), int(ts), CREATE, mitre)
    return None


def _lateral_signal(env):
    """(tenant, compte, ts_ms, hote_cible) si l'enveloppe est une connexion a distance
    (service distant T1021/sous-tech. ou tactique TA0008) portant un compte et un hote
    cible. Sinon None. L'hote cible est celui vers lequel la session s'ouvre."""
    if not isinstance(env, dict):
        return None
    ts = env.get("time_ms")
    account = _account_value(env)
    host = _host_value(env)
    if ts is None or account in (None, "") or host is None:
        return None
    finding = env.get("finding") or {}
    mitre = finding.get("mitre")
    parent = mitre.split(".")[0] if isinstance(mitre, str) else None
    if parent == LATERAL_TECHNIQUE or finding.get("tactic") == LATERAL_TACTIC:
        return (str(env.get("tenant") or "default"), str(account), int(ts), host)
    return None


def _seen(first_ms, last_ms):
    """Bornes temporelles HONNETES de la salve correlee : plus ancien signal encore en
    fenetre (`first_seen`) et signal declencheur (`last_seen`), en ms epoch, plus la duree
    couverte (`span_seconds`). Pose la brique d'un indicateur de PERSISTANCE d'attaque : le
    consommateur agrege min(first_seen)/max(last_seen) par (tenant, chaine) a travers les
    enveloppes pour savoir depuis combien de temps une chaine est active, sans re-correler.
    Jamais negatif (garde horloge). Mono-evenement -> first == last, span 0."""
    span = (int(last_ms) - int(first_ms)) // _MS
    return {"first_seen": int(first_ms), "last_seen": int(last_ms),
            "span_seconds": span if span > 0 else 0}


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
        return [self._detection(tenant, ip, ts, subtech, tactic, sev, label, detail, distinct,
                                first_ms=win[0][0])]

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
                                rule_id="authentication_success", first_ms=win[0][0])]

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
                   rule_id="authentication_failed", first_ms=None):
        window_s = self.window_ms // _MS
        msg = f"Correlation {label} : {ip} -> {detail} en {window_s}s"
        return _envelope(
            "authentication", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "source_ip": ip, "distinct_users": distinct,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id=rule_id,
            device={"hostname": None, "uid": None, "ip": ip},
            observables=_dedupe_observables([("ip", ip)]))


class ExfiltrationDetector:
    """Detecteur a fenetre glissante par (tenant, hote). `observe(env)` renvoie la liste
    (0 ou 1) des detections d'exfiltration declenchees par cet evenement.

    T1041 n'est derive que lorsque la fenetre prouve les DEUX conditions sur le meme
    hote : un marqueur d'ACCES prealable (compte valide / acces initial) ET un volume
    SORTANT cumule >= seuil. Un gros transfert seul reste silencieux (ce peut etre une
    sauvegarde legitime) : l'IA propose, le controle deterministe tranche (CLAUDE.md)."""

    def __init__(self, window_seconds=EXFIL_WINDOW_SECONDS, min_bytes=EXFIL_MIN_BYTES):
        self.window_ms = int(window_seconds) * _MS
        self.min_bytes = int(min_bytes)
        self._win = {}       # (tenant, hote) -> deque[(ts_ms, genre, octets)]
        self._emitted = {}   # (tenant, hote) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _exfil_signal(env)
        if sig is None:
            return []
        tenant, host, ts, kind, nbytes = sig
        key = (tenant, host)
        win = self._win.setdefault(key, deque())
        win.append((ts, kind, nbytes))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        if kind != EGRESS:
            return []                     # un acces seul ne prouve pas l'exfiltration
        has_access = any(k == ACCESS for _, k, _ in win)
        total = sum(b for _, k, b in win if k == EGRESS)
        if not has_access or total < self.min_bytes:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par hote
        self._emitted[key] = True
        return [self._detection(tenant, host, ts, total, first_ms=win[0][0])]

    def _detection(self, tenant, host, ts, total, first_ms=None):
        window_s = self.window_ms // _MS
        subtech, tactic, sev, label = _EXFIL
        mb = round(total / BYTES_PER_MB, 1)
        msg = f"Correlation {label} : {host} -> {mb} Mo sortants apres acces, en {window_s}s"
        return _envelope(
            NETWORK_FAMILY, severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, "egress_bytes": total,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="network_egress",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


class RansomwareDetector:
    """Detecteur a fenetre glissante par (tenant, hote). `observe(env)` renvoie la liste
    (0 ou 1) des detections de rancongiciel declenchees par cet evenement.

    T1486 n'est derive que lorsque le nombre de fichiers DISTINCTS modifies/chiffres par
    un meme hote depasse le seuil dans la fenetre -- la signature du chiffrement de masse.
    Un seul fichier modifie ne prouve rien : seul le volume de fichiers distincts compte."""

    def __init__(self, window_seconds=RANSOMWARE_WINDOW_SECONDS, min_files=RANSOMWARE_MIN_FILES):
        self.window_ms = int(window_seconds) * _MS
        self.min_files = int(min_files)
        self._win = {}       # (tenant, hote) -> deque[(ts_ms, chemin)]
        self._emitted = {}   # (tenant, hote) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _file_change_signal(env)
        if sig is None:
            return []
        tenant, host, ts, path = sig
        key = (tenant, host)
        win = self._win.setdefault(key, deque())
        win.append((ts, path))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        distinct = {p for _, p in win}
        if len(distinct) < self.min_files:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par hote
        self._emitted[key] = True
        return [self._detection(tenant, host, ts, len(distinct), first_ms=win[0][0])]

    def _detection(self, tenant, host, ts, count, first_ms=None):
        window_s = self.window_ms // _MS
        subtech, tactic, sev, label = _RANSOMWARE
        msg = f"Correlation {label} : {host} -> {count} fichiers distincts modifies en {window_s}s"
        return _envelope(
            FILE_FAMILY, severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, "distinct_files": count,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="ransomware",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


class RestorationInhibitionDetector:
    """Detecteur de suppression de clichés / sauvegardes (T1490). `observe(env)` renvoie
    la liste (0 ou 1) des detections declenchees par cet evenement. Signature a evenement
    unique (une commande destructrice suffit), avec anti-flood par (tenant, hote) : une
    seule detection par fenetre courte, pour ne pas dupliquer sur des logs repetes."""

    def __init__(self, window_seconds=RESTORATION_INHIBITION_WINDOW_SECONDS):
        self.window_ms = int(window_seconds) * _MS
        self._last = {}   # (tenant, hote) -> ts_ms de la derniere emission

    def observe(self, env):
        sig = _inhibition_signal(env)
        if sig is None:
            return []
        tenant, host, ts = sig
        key = (tenant, host)
        last = self._last.get(key)
        if last is not None and ts - last < self.window_ms:
            return []                     # deja signale recemment pour cet hote
        self._last[key] = ts
        return [self._detection(tenant, host, ts)]

    def _detection(self, tenant, host, ts):
        subtech, tactic, sev, label = _RESTORE_INHIBIT
        msg = f"Correlation {label} : {host} -> suppression de cliches/sauvegardes"
        return _envelope(
            "process", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, **_seen(ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="ransomware",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


class PrivilegeChainDetector:
    """Detecteur a fenetre glissante par (tenant, compte). `observe(env)` renvoie la liste
    (0 ou 1) des detections de chaine persistance->escalade declenchees par cet evenement.

    On ne derive la chaine que lorsque la fenetre prouve, sur le MEME compte, une CREATION
    (T1136/T1098) PUIS une ELEVATION (T1068/T1548) : un compte fraichement cree qui obtient
    aussitot des privileges. Une elevation seule (sans creation recente) reste silencieuse."""

    def __init__(self, window_seconds=PRIV_CHAIN_WINDOW_SECONDS):
        self.window_ms = int(window_seconds) * _MS
        self._win = {}       # (tenant, compte) -> deque[(ts_ms, genre, technique)]
        self._emitted = {}   # (tenant, compte) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _chain_signal(env)
        if sig is None:
            return []
        tenant, account, ts, kind, tech = sig
        key = (tenant, account)
        win = self._win.setdefault(key, deque())
        win.append((ts, kind, tech))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        if kind != ESCALATE:
            return []                     # une creation seule ne prouve pas la chaine
        has_create = any(k == CREATE for _, k, _ in win)
        if not has_create:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par compte
        self._emitted[key] = True
        return [self._detection(tenant, account, ts, tech, first_ms=win[0][0])]

    def _detection(self, tenant, account, ts, tech, first_ms=None):
        tactic, sev, label = _PRIV_CHAIN
        # La technique derivee est celle de l'elevation observee (sinon T1068 par defaut).
        subtech = tech if tech in ESCALATION_TECHNIQUES else ESCALATION_TECHNIQUES[0]
        msg = f"Correlation {label} : compte {account} cree puis eleve ({subtech})"
        return _envelope(
            "authentication", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "account": account, "escalation": subtech,
                 **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="privilege_escalation",
            device={"hostname": None, "uid": None, "ip": None},
            observables=_dedupe_observables([("user", account)]))


class LateralMovementDetector:
    """Detecteur a fenetre glissante par (tenant, compte). `observe(env)` renvoie la liste
    (0 ou 1) des detections de deplacement lateral declenchees par cet evenement.

    T1021 n'est derive que lorsqu'un meme compte ouvre des sessions distantes vers un nombre
    d'hotes DISTINCTS superieur au seuil dans la fenetre. Un seul hote, ou le meme hote
    repete, ne prouve rien : seul l'eventail d'hotes distincts fait foi."""

    def __init__(self, window_seconds=LATERAL_WINDOW_SECONDS, min_hosts=LATERAL_MIN_HOSTS):
        self.window_ms = int(window_seconds) * _MS
        self.min_hosts = int(min_hosts)
        self._win = {}       # (tenant, compte) -> deque[(ts_ms, hote)]
        self._emitted = {}   # (tenant, compte) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _lateral_signal(env)
        if sig is None:
            return []
        tenant, account, ts, host = sig
        key = (tenant, account)
        win = self._win.setdefault(key, deque())
        win.append((ts, host))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        distinct = {h for _, h in win}
        if len(distinct) < self.min_hosts:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par compte
        self._emitted[key] = True
        return [self._detection(tenant, account, ts, len(distinct), first_ms=win[0][0])]

    def _detection(self, tenant, account, ts, count, first_ms=None):
        window_s = self.window_ms // _MS
        subtech, tactic, sev, label = _LATERAL
        msg = f"Correlation {label} : compte {account} -> {count} hotes distincts en {window_s}s"
        return _envelope(
            "authentication", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "account": account, "distinct_hosts": count,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="authentication_success",
            device={"hostname": None, "uid": None, "ip": None},
            observables=_dedupe_observables([("user", account)]))


class DefenseEvasionDetector:
    """Detecteur a fenetre glissante par (tenant, hote). `observe(env)` renvoie la liste
    (0 ou 1) des detections T1562 declenchees par cet evenement.

    On ne derive l'alteration des defenses que lorsqu'un MEME hote cumule un nombre d'actions
    DISTINCTES (pare-feu, EDR, audit, journaux...) superieur au seuil dans la fenetre. Une
    seule action, ou la meme action repetee, ne declenche pas : c'est l'accumulation d'actions
    distinctes qui signe l'aveuglement du SOC avant l'impact."""

    def __init__(self, window_seconds=DEFENSE_EVASION_WINDOW_SECONDS,
                 min_actions=DEFENSE_EVASION_MIN_ACTIONS):
        self.window_ms = int(window_seconds) * _MS
        self.min_actions = int(min_actions)
        self._win = {}       # (tenant, hote) -> deque[(ts_ms, action)]
        self._emitted = {}   # (tenant, hote) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _evasion_signal(env)
        if sig is None:
            return []
        tenant, host, ts, action = sig
        key = (tenant, host)
        win = self._win.setdefault(key, deque())
        win.append((ts, action))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        distinct = {a for _, a in win}
        if len(distinct) < self.min_actions:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par hote
        self._emitted[key] = True
        return [self._detection(tenant, host, ts, sorted(distinct), first_ms=win[0][0])]

    def _detection(self, tenant, host, ts, actions, first_ms=None):
        window_s = self.window_ms // _MS
        technique, tactic, sev, label = _DEFENSE_EVASION
        joined = ", ".join(actions)
        msg = (f"Correlation {label} : {host} -> {len(actions)} actions distinctes "
               f"en {window_s}s ({joined})")
        return _envelope(
            "process", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, "actions": actions,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=technique, tactic=tactic, rule_id="defense_evasion",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


class DiscoveryBurstDetector:
    """Detecteur a fenetre glissante par (tenant, hote). `observe(env)` renvoie la liste
    (0 ou 1) des detections T1087/TA0007 declenchees par cet evenement.

    On ne derive la reconnaissance sur hote que lorsqu'un MEME hote cumule un nombre de
    CATEGORIES de decouverte DISTINCTES (comptes, systeme, reseau, connexions, processus,
    partages/AD) superieur au seuil dans la fenetre. Une seule commande, ou plusieurs de la
    meme categorie, ne declenchent pas : c'est l'enchainement de categories distinctes qui
    signe une reconnaissance active « mains sur le clavier »."""

    def __init__(self, window_seconds=DISCOVERY_WINDOW_SECONDS, min_actions=DISCOVERY_MIN_ACTIONS):
        self.window_ms = int(window_seconds) * _MS
        self.min_actions = int(min_actions)
        self._win = {}
        self._emitted = {}

    def observe(self, env):
        sig = _discovery_signal(env)
        if sig is None:
            return []
        tenant, host, ts, category = sig
        key = (tenant, host)
        win = self._win.setdefault(key, deque())
        win.append((ts, category))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        distinct = {c for _, c in win}
        if len(distinct) < self.min_actions:
            return []
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par hote
        self._emitted[key] = True
        return [self._detection(tenant, host, ts, sorted(distinct), first_ms=win[0][0])]

    def _detection(self, tenant, host, ts, categories, first_ms=None):
        window_s = self.window_ms // _MS
        technique, tactic, sev, label = _DISCOVERY
        joined = ", ".join(categories)
        msg = (f"Correlation {label} : {host} -> {len(categories)} categories de decouverte "
               f"en {window_s}s ({joined})")
        return _envelope(
            "process", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, "categories": categories,
                 "window_seconds": window_s, **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=technique, tactic=tactic, rule_id="discovery",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


class FootholdDetector:
    """Detecteur a fenetre glissante par (tenant, hote). `observe(env)` renvoie la liste
    (0 ou 1) des detections de chaine execution->persistance declenchees par cet evenement.

    On ne derive la chaine que lorsque la fenetre prouve, sur le MEME hote, une EXECUTION
    (TA0002) PUIS une PERSISTANCE (TA0003) : un foothold durable etabli apres une execution.
    Une persistance seule (sans execution recente) reste silencieuse : elle peut relever
    d'une operation d'administration legitime."""

    def __init__(self, window_seconds=FOOTHOLD_WINDOW_SECONDS):
        self.window_ms = int(window_seconds) * _MS
        self._win = {}       # (tenant, hote) -> deque[(ts_ms, genre, technique)]
        self._emitted = {}   # (tenant, hote) -> True si deja emis pour cette salve

    def observe(self, env):
        sig = _foothold_signal(env)
        if sig is None:
            return []
        tenant, host, ts, kind, tech = sig
        key = (tenant, host)
        win = self._win.setdefault(key, deque())
        win.append((ts, kind, tech))
        horizon = ts - self.window_ms
        while win and win[0][0] < horizon:
            win.popleft()
        if not win:
            self._emitted.pop(key, None)
            return []
        if kind != PERSIST:
            return []                     # une execution seule ne prouve pas le foothold
        if not any(k == EXEC for _, k, _ in win):
            return []                     # persistance sans execution recente : silencieux
        if self._emitted.get(key):
            return []                     # une seule detection par salve et par hote
        self._emitted[key] = True
        return [self._detection(tenant, host, ts, tech, first_ms=win[0][0])]

    def _detection(self, tenant, host, ts, tech, first_ms=None):
        tactic, sev, label = _FOOTHOLD
        subtech = tech if tech in PERSISTENCE_TECHNIQUES else PERSISTENCE_TECHNIQUES[0]
        msg = f"Correlation {label} : {host} -> execution puis persistance ({subtech})"
        return _envelope(
            "process", severity_id=_sev(sev), time=ts, message=msg,
            feature="Correlation", tenant=tenant,
            raw={"pattern": label, "host": host, "persistence": subtech,
                 **_seen(first_ms if first_ms is not None else ts, ts)},
            mitre=subtech, tactic=tactic, rule_id="persistence",
            device={"hostname": host, "uid": None, "ip": None},
            observables=_dedupe_observables([("host", host)]))


def correlate(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur neuf et renvoie toutes les
    detections derivees, dans l'ordre de declenchement."""
    det = CredentialAttackDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_foothold(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur de prise de pied neuf et renvoie
    toutes les detections execution->persistance derivees, dans l'ordre de declenchement."""
    det = FootholdDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_defense_evasion(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur d'alteration des defenses neuf et
    renvoie toutes les detections T1562 derivees, dans l'ordre de declenchement."""
    det = DefenseEvasionDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_discovery(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur de reconnaissance sur hote neuf et
    renvoie toutes les detections T1087/TA0007 derivees, dans l'ordre de declenchement."""
    det = DiscoveryBurstDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_lateral(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur de deplacement lateral neuf et
    renvoie toutes les detections T1021 derivees, dans l'ordre de declenchement."""
    det = LateralMovementDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_privilege_chain(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur de chaine persistance->escalade
    neuf et renvoie toutes les detections derivees, dans l'ordre de declenchement."""
    det = PrivilegeChainDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_restoration_inhibition(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur d'inhibition de restauration
    neuf et renvoie toutes les detections T1490 derivees, dans l'ordre de declenchement."""
    det = RestorationInhibitionDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_ransomware(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur de rancongiciel neuf et renvoie
    toutes les detections T1486 derivees, dans l'ordre de declenchement."""
    det = RansomwareDetector(**kwargs)
    out = []
    for env in envelopes:
        out.extend(det.observe(env))
    return out


def correlate_exfil(envelopes, **kwargs):
    """Rejoue une sequence d'enveloppes dans un detecteur d'exfiltration neuf et renvoie
    toutes les detections T1041 derivees, dans l'ordre de declenchement."""
    det = ExfiltrationDetector(**kwargs)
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
        detectors = (ExfiltrationDetector(), RansomwareDetector(),
                     RestorationInhibitionDetector(), PrivilegeChainDetector(),
                     LateralMovementDetector(), DefenseEvasionDetector(),
                     FootholdDetector(), DiscoveryBurstDetector())
        published, last_off = 0, cons.committed()
        for off, rec in records:
            v = rec.get("v")
            for d in det.observe(v):
                bus.publish(dest, d, tenant=tenant)
                published += 1
            for extra in detectors:
                for d in extra.observe(v):
                    bus.publish(dest, d, tenant=tenant)
                    published += 1
            last_off = off + 1
        if commit:
            cons.commit(last_off)
        if published:
            out[tenant] = published
    return out


def chain_persistence(detections):
    """Agrege la PERSISTANCE d'une chaine a partir des enveloppes de correlation : pour
    chaque (tenant, motif), la premiere et la derniere observation (min `first_seen` /
    max `last_seen`, ms epoch), la duree d'activite couverte (`active_seconds`) et le nombre
    de declenchements. Repond honnetement a « depuis combien de temps cette chaine est-elle
    active ? » a travers plusieurs salves, sans re-correler. Les enveloppes sans bornes
    temporelles (non correlees) sont ignorees. Trie du plus recemment actif au plus ancien."""
    acc = {}
    for env in detections:
        raw = env.get("raw") if isinstance(env, dict) else None
        if not isinstance(raw, dict):
            continue
        first, last = raw.get("first_seen"), raw.get("last_seen")
        if not isinstance(first, int) or not isinstance(last, int):
            continue
        finding = env.get("finding") or {}
        key = (env.get("tenant"), raw.get("pattern"))
        cur = acc.get(key)
        if cur is None:
            acc[key] = {"tenant": env.get("tenant"), "pattern": raw.get("pattern"),
                        "mitre": finding.get("mitre"), "tactic": finding.get("tactic"),
                        "first_seen": first, "last_seen": last, "count": 1}
        else:
            cur["first_seen"] = min(cur["first_seen"], first)
            cur["last_seen"] = max(cur["last_seen"], last)
            cur["count"] += 1
    rows = list(acc.values())
    for row in rows:
        row["active_seconds"] = (row["last_seen"] - row["first_seen"]) // _MS
    rows.sort(key=lambda r: r["last_seen"], reverse=True)
    return rows


def _host_of(env):
    """Hote d'une enveloppe : raw.host en priorite, sinon device.hostname. None sinon."""
    raw = env.get("raw") if isinstance(env.get("raw"), dict) else {}
    host = raw.get("host")
    if host:
        return host
    device = env.get("device") if isinstance(env.get("device"), dict) else {}
    return device.get("hostname")


_KILL_CHAIN_MIN_STAGES = 3


def kill_chain_progression(detections, min_stages=_KILL_CHAIN_MIN_STAGES):
    """Mesure la LARGEUR d'une attaque, en complement de chain_persistence qui en mesure
    la DUREE : pour chaque (tenant, hote), le nombre de TACTIQUES ATT&CK distinctes
    observees et les techniques associees. Un hote qui cumule plusieurs tactiques
    distinctes (acces -> elevation -> lateralisation -> impact...) est une campagne
    MULTI-ETAPES en cours, au-dela d'une seule chaine. Deterministe, sans re-correler.
    Les enveloppes sans tactique ou sans hote sont ignorees. Trie par nombre d'etapes
    decroissant puis activite la plus recente."""
    acc = {}
    for env in detections:
        if not isinstance(env, dict):
            continue
        finding = env.get("finding") or {}
        tactic = finding.get("tactic")
        host = _host_of(env)
        if not tactic or not host:
            continue
        raw = env.get("raw") if isinstance(env.get("raw"), dict) else {}
        key = (env.get("tenant"), host)
        cur = acc.get(key)
        if cur is None:
            cur = acc[key] = {"tenant": env.get("tenant"), "host": host, "tactics": {},
                              "first_seen": None, "last_seen": None, "count": 0}
        cur["count"] += 1
        techs = cur["tactics"].setdefault(tactic, set())
        mitre = finding.get("mitre")
        if mitre:
            techs.add(mitre)
        first, last = raw.get("first_seen"), raw.get("last_seen")
        if isinstance(first, int):
            cur["first_seen"] = first if cur["first_seen"] is None else min(cur["first_seen"], first)
        if isinstance(last, int):
            cur["last_seen"] = last if cur["last_seen"] is None else max(cur["last_seen"], last)
    rows = []
    for v in acc.values():
        tactics = sorted(v["tactics"])
        techniques = sorted({m for s in v["tactics"].values() for m in s})
        span = None
        if isinstance(v["first_seen"], int) and isinstance(v["last_seen"], int):
            span = (v["last_seen"] - v["first_seen"]) // _MS
        rows.append({"tenant": v["tenant"], "host": v["host"], "tactics": tactics,
                     "techniques": techniques, "stage_count": len(tactics), "count": v["count"],
                     "multi_stage": len(tactics) >= min_stages, "first_seen": v["first_seen"],
                     "last_seen": v["last_seen"], "span_seconds": span})
    rows.sort(key=lambda r: (r["stage_count"], r["last_seen"] or 0), reverse=True)
    return rows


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
    derived = (correlate(envs) + correlate_exfil(envs) + correlate_ransomware(envs)
               + correlate_restoration_inhibition(envs) + correlate_privilege_chain(envs)
               + correlate_lateral(envs))
    for d in derived:
        sys.stdout.write(json.dumps(d, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
