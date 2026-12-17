#!/usr/bin/env node
// Hook PreToolUse(Write|Edit) : protège les contrats et bloque les secrets.
import { readFileSync } from "node:fs";

let ev = {};
try { ev = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
const path = ev?.tool_input?.file_path ?? ev?.tool_input?.path ?? "";
const content = ev?.tool_input?.content ?? ev?.tool_input?.new_string ?? "";

// 1) Secrets en clair -> blocage dur.
const SECRET = /(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|xox[baprs]-[A-Za-z0-9-]+)/;
if (SECRET.test(content)) {
  out({ decision: "block", reason: "guard-write: secret en clair détecté. Utiliser OpenBao (CLAUDE.md §6)." });
}

// 2) Contrats : modifiables, mais on exige une mention explicite du contrat
//    pour forcer la mise à jour conjointe code+contrat (contracts-first).
const CONTRACT = /\/packages\/(contracts|db|authz)\//;
if (CONTRACT.test(path)) {
  out({
    decision: "approve",
    reason: "guard-write: fichier de contrat — vérifie que le code consommateur suit (CLAUDE.md §1).",
  });
}

out({ decision: "approve" });

function out(o) { process.stdout.write(JSON.stringify(o)); process.exit(0); }
