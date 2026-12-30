#!/usr/bin/env bash
# Non-regression : durcissement du defaut ADMIN_CIDR=any.
# - Le chemin NON-INTERACTIF (pipe/--yes/dry-run) n'est JAMAIS bloque : ADMIN_CIDR reste 'any'.
# - Le chemin INTERACTIF propose une plage (acceptee), ou confirme l'ouverture (Entree),
#   ou re-demande apres une saisie invalide.
# La couture _is_interactive_install est surchargee pour exercer la branche interactive
# sans pseudo-TTY.
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../install/sentinel-agentic-soc-install.sh"

# Extraction des 3 fonctions, de '_is_cidr_list' jusqu'a la fin de '_preflight_admin_cidr_prompt'.
SNIPPET=$(awk '/^# Valide une liste de CIDR/{f=1} f{print} /saisies invalides"$/{print "}"; exit}' "$INSTALLER")
[[ "$SNIPPET" == *"_preflight_admin_cidr_prompt()"* && "$SNIPPET" == *"_is_cidr_list()"* && "$SNIPPET" == *"_is_interactive_install()"* ]] \
  || { echo "FAIL: extraction des fonctions impossible"; exit 1; }

pass=0; fail=0
ok(){ printf 'ok   : %s\n' "$1"; ((pass++)) || true; }
ko(){ printf 'FAIL : %s\n' "$1"; ((fail++)) || true; }

# Harnais : stubs warn/ok, surcharge d'interactivite, saisie fournie via heredoc.
# $1 = override _is_interactive_install (0=oui interactif / 1=non), $2 = valeur ADMIN_CIDR initiale,
# stdin = reponses saisies. Imprime 'RESULT=<ADMIN_CIDR final>'.
run_prompt() {
  local interactive=$1 init=$2
  bash -c "
    warn(){ :; }; ok(){ :; }
    ASSUME_YES=0; DRY_RUN=0; CMD=install
    $SNIPPET
    _is_interactive_install() { return $interactive; }
    ADMIN_CIDR='$init'
    _preflight_admin_cidr_prompt
    echo \"RESULT=\$ADMIN_CIDR\"
  " 2>/dev/null
}

# --- Validateur _is_cidr_list ---
val() { bash -c "$SNIPPET"$'\n''_is_cidr_list "$1"' _ "$1"; }
val "203.0.113.0/24"            && ok "valide CIDR /24"            || ko "203.0.113.0/24 rejete"
val "10.0.0.5"                  && ok "valide IPv4 nue"            || ko "10.0.0.5 rejete"
val "10.0.0.0/8,192.168.1.0/24" && ok "valide liste de CIDR"      || ko "liste rejetee"
val "any"        && ko "'any' accepte a tort"        || ok "rejette 'any'"
val "300.1.1.1"  && ko "octet 300 accepte a tort"    || ok "rejette octet hors plage"
val "10.0.0.0/33" && ko "/33 accepte a tort"         || ok "rejette prefixe /33"
val "pas-une-ip" && ko "texte accepte a tort"        || ok "rejette texte"

# --- Chemin non-interactif : ne bloque pas, garde 'any' ---
out=$(printf '203.0.113.0/24\n' | run_prompt 1 any)   # 1 = _is_interactive_install faux
[[ "$out" == "RESULT=any" ]] && ok "non-interactif : ADMIN_CIDR reste 'any' (pas de blocage)" \
  || ko "non-interactif -> $out"

# --- Interactif : saisie d'une plage valide -> adoptee ---
out=$(printf '203.0.113.0/24\n' | run_prompt 0 any)   # 0 = interactif
[[ "$out" == "RESULT=203.0.113.0/24" ]] && ok "interactif : plage valide adoptee" \
  || ko "interactif plage -> $out"

# --- Interactif : Entree vide -> confirme l'ouverture, reste 'any' ---
out=$(printf '\n' | run_prompt 0 any)
[[ "$out" == "RESULT=any" ]] && ok "interactif : Entree confirme l'ouverture (any)" \
  || ko "interactif entree vide -> $out"

# --- Interactif : saisie invalide puis valide -> re-demande puis adopte ---
out=$(printf 'bad\n10.0.0.0/8\n' | run_prompt 0 any)
[[ "$out" == "RESULT=10.0.0.0/8" ]] && ok "interactif : re-demande apres invalide puis adopte" \
  || ko "interactif invalide->valide -> $out"

# --- ADMIN_CIDR deja restreint : aucun prompt, inchange ---
out=$(printf 'x\n' | run_prompt 0 "172.16.0.0/12")
[[ "$out" == "RESULT=172.16.0.0/12" ]] && ok "deja restreint : aucun prompt" \
  || ko "deja restreint -> $out"

# --- Cablage : phase_preflight appelle _preflight_admin_cidr_prompt ---
awk '/^phase_preflight\(\) \{/{f=1} f&&/_preflight_admin_cidr_prompt/{print "found"; exit}' "$INSTALLER" | grep -q found \
  && ok "phase_preflight appelle _preflight_admin_cidr_prompt" || ko "cablage preflight manquant"

echo "----"
echo "admin-cidr-prompt : $pass reussis, $fail echoues"
[[ "$fail" -eq 0 ]]
