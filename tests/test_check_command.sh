#!/usr/bin/env bash
# Test de 'sentinel-soc check' (cmd_check) : diagnostic preflight en lecture seule.
# Integre les VRAIES fonctions pures (_port_holder, _series_guard_verdict,
# _version_major) et ne mocke que les sondes systeme (ss, dpkg-query).
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"
FN_MAJOR=$(grep -E '^_version_major\(\) \{' "$INSTALLER")
FN_VERDICT=$(sed -n '/^_series_guard_verdict() {/,/^}/p' "$INSTALLER")
FN_HOLDER=$(sed -n '/^_port_holder() {/,/^}/p' "$INSTALLER")
FN_CHECK=$(sed -n '/^cmd_check() {/,/^}/p' "$INSTALLER")
for n in FN_MAJOR FN_VERDICT FN_HOLDER FN_CHECK; do
  [[ -n "${!n}" ]] || { echo "FAIL: extraction $n vide"; exit 1; }
done
ALL="$FN_MAJOR"$'\n'"$FN_VERDICT"$'\n'"$FN_HOLDER"$'\n'"$FN_CHECK"

pass=0; fail=0
# run <rc attendu> <motif attendu> <VARS...>
run() {
  local want_rc="$1" want_msg="$2"; shift 2
  local out rc
  out=$(env WAZUH_SERIES=4.14 "$@" bash -c '
    set -Eeuo pipefail
    die(){ printf "DIE: %s\n" "$*" >&2; exit 1; }
    ss(){ local port="${3##*:}"; eval "printf \"%s\" \"\${HOLDER_${port}:-}\""; [[ -n "${port}" ]]; }
    dpkg-query(){ case "$*" in *wazuh-manager*) printf "%s" "${MGR:-}";; *wazuh-indexer*) printf "%s" "${IDX:-}";; *wazuh-dashboard*) printf "%s" "${DSH:-}";; esac; }
    '"$ALL"'
    cmd_check
  ' 2>&1) && rc=0 || rc=$?
  if [[ "$rc" == "$want_rc" ]] && grep -qE "$want_msg" <<<"$out"; then
    printf 'ok   : rc=%s /%s/\n' "$want_rc" "$want_msg"; ((pass++)) || true
  else
    printf 'FAIL : attendu rc=%s /%s/, obtenu rc=%s :\n%s\n' "$want_rc" "$want_msg" "$rc" "$out"; ((fail++)) || true
  fi
}

# 1) Hote pret : ports libres, manager en 4.14 -> rc 0.
run 0 "hote PRET" MGR="4.14.12-1"

# 2) Socle vierge (aucun paquet) : ports libres -> rc 0.
run 0 "socle vierge"

# 3) Port 80 pris par apache2 -> rc 1, coupable nomme.
run 1 "port 80 tenu par : apache2" MGR="4.14.12-1" \
  'HOLDER_80=users:(("apache2",pid=42,fd=6))'

# 4) Wazuh 5.0 installe -> rc 1, serie signalee.
run 1 "serie 5.x" MGR="5.0.0" IDX="5.0.0" DSH="5.0.0"

# 5) Etat mixte (indexeur monte seul) -> rc 1.
run 1 "MIXTE" MGR="4.14.12-1" IDX="5.0.0"

# 6) Deux blocages (port + serie) -> rc compte 2.
run 2 "2 blocage" MGR="5.0.0" 'HOLDER_443=users:(("haproxy",pid=9))'

# 7) Posture : ADMIN_CIDR=any (defaut) -> recommandation, mais PAS un blocage (rc 0).
run 0 "ADMIN_CIDR=any" MGR="4.14.12-1"
run 0 "recommandation" MGR="4.14.12-1"

# 8) Posture : ADMIN_CIDR restreint -> OK, pas d'avertissement.
run 0 "surface d'admin restreinte" MGR="4.14.12-1" ADMIN_CIDR="10.0.0.0/24"

echo "----"
echo "check-command : $pass réussis, $fail échoués"
[[ "$fail" -eq 0 ]]
