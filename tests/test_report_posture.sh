#!/usr/bin/env bash
# Non-regression : commande 'sentinel-soc report-posture' qui ferme la boucle SENTINEL -> Vigie.
# - _posture_payload mappe ADMIN_CIDR : any -> open/null ; une plage -> restricted/plage.
# - cmd_report_posture transmet par PUT sur /v1/admin/network-posture quand configure ;
#   degrade honnetement (pas d'echec) sans VIGIE_API_URL/TOKEN.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Extraction de _posture_payload + cmd_report_posture.
SNIPPET=$(awk '/^# Construit le corps JSON de posture/{f=1} f{print} f&&/^cmd_report_posture\(\) \{/{g=1} g&&/^}/{exit}' "$INSTALLER")
[[ "$SNIPPET" == *"_posture_payload()"* && "$SNIPPET" == *"cmd_report_posture()"* ]] \
  || { echo "FAIL: extraction impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

# --- _posture_payload ---
payload() { ADMIN_CIDR="$1" SN="$SNIPPET" bash -c 'eval "$SN"; _posture_payload'; }

out=$(payload any)
[[ "$out" == '{"admin_surface":"open","admin_cidr":null}' ]] \
  && ok "any -> open / admin_cidr null" || ko "any -> $out"
out=$(payload 0.0.0.0/0)
[[ "$out" == '{"admin_surface":"open","admin_cidr":null}' ]] \
  && ok "0.0.0.0/0 -> open / null" || ko "0.0.0.0/0 -> $out"
out=$(payload "203.0.113.0/24")
[[ "$out" == '{"admin_surface":"restricted","admin_cidr":"203.0.113.0/24"}' ]] \
  && ok "plage -> restricted avec la plage" || ko "plage -> $out"

# --- cmd_report_posture : configure -> PUT sur le bon endpoint avec le corps ---
run_cfg() {
  ADMIN_CIDR="$1" VIGIE_API_URL="$2" VIGIE_API_TOKEN="tok-xyz" SN="$SNIPPET" bash -c '
    warn(){ :; }; ok(){ :; }
    # mock curl : journalise ses arguments, renvoie le code voulu via CURL_CODE
    curl(){ printf "%s\n" "$*" >>"$CURL_LOG"; printf "%s" "${CURL_CODE:-200}"; }
    eval "$SN"
    cmd_report_posture
  '
}

CURL_LOG=$(mktemp); export CURL_LOG CURL_CODE=200
run_cfg "203.0.113.0/24" "https://vigie.example.com/" >/dev/null
log=$(cat "$CURL_LOG")
grep -q -- "-X PUT" <<<"$log" && ok "methode PUT utilisee" || ko "pas de PUT: $log"
grep -q "https://vigie.example.com/v1/admin/network-posture" <<<"$log" \
  && ok "endpoint /v1/admin/network-posture (double slash evite)" || ko "endpoint: $log"
grep -q 'restricted' <<<"$log" && grep -q 'Bearer tok-xyz' <<<"$log" \
  && ok "corps posture + jeton Bearer transmis" || ko "corps/jeton: $log"
: >"$CURL_LOG"

# --- echec HTTP -> code retour non nul ---
export CURL_CODE=500
if run_cfg "203.0.113.0/24" "https://vigie.example.com" >/dev/null 2>&1; then
  ko "HTTP 500 devrait faire echouer la commande"
else
  ok "HTTP 500 -> code retour non nul"
fi
unset CURL_CODE
rm -f "$CURL_LOG"

# --- non configure -> degrade sans echec, sans appel curl ---
NC_LOG=$(mktemp)
if ADMIN_CIDR=any SN="$SNIPPET" NC_LOG="$NC_LOG" bash -c '
     warn(){ :; }; ok(){ :; }
     curl(){ echo "CURL_CALLED" >>"$NC_LOG"; }
     eval "$SN"
     cmd_report_posture >/dev/null
   '; then
  [[ ! -s "$NC_LOG" ]] && ok "non configure -> aucun appel curl, retour 0" || ko "curl appele sans config"
else
  ko "non configure devrait retourner 0"
fi
rm -f "$NC_LOG"

# --- cablage CLI + aide ---
grep -qE '^\s*report-posture\) cmd_report_posture ;;' "$INSTALLER" \
  && ok "sous-commande report-posture cablee" || ko "dispatch report-posture absent"
grep -qE '^\s*report-posture\s+transmet la posture' "$INSTALLER" \
  && ok "entree d'aide report-posture presente" || ko "aide report-posture absente"

echo "----"
echo "report-posture : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
