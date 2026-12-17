#!/usr/bin/env node
// Hook PreToolUse(Bash) : refuse les commandes destructrices ou exfiltrantes.
// Lit l'évènement JSON sur stdin, écrit une décision JSON sur stdout.
import { readFileSync } from "node:fs";

const DENY = [
  /\brm\s+-rf\s+\/(?!home|tmp|\w)/,          // rm -rf sur une racine système
  /\b(curl|wget)\b[^|]*\|\s*(sh|bash)\b/,     // pipe réseau -> shell
  /\bgit\s+push\b.*--force\b/,                 // force-push
  /\bDROP\s+(DATABASE|SCHEMA)\b/i,
  /\bkubectl\s+delete\b.*\b(ns|namespace|--all)\b/,
  /\b(AKIA|ghp_|xox[baprs]-)/,                 // secrets en clair dans la commande
];

let ev = {};
try { ev = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
const cmd = ev?.tool_input?.command ?? "";

for (const re of DENY) {
  if (re.test(cmd)) {
    process.stdout.write(JSON.stringify({
      decision: "block",
      reason: `guard-bash: commande refusée (motif ${re}). Voir CLAUDE.md.`,
    }));
    process.exit(0);
  }
}
process.stdout.write(JSON.stringify({ decision: "approve" }));
