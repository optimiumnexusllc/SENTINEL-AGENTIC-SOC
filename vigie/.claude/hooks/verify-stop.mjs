#!/usr/bin/env node
// Hook Stop : "définition de terminé". Lance les vérifications disponibles et
// bloque la clôture si l'une échoue. Chaque étape est optionnelle selon la
// phase (une étape absente n'échoue pas ; une étape présente qui casse, oui).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const steps = [
  { when: "packages/content", run: ["python3", "-m", "unittest", "discover", "-s", "packages/content/tests"] },
  { when: "packages/contracts/openapi.yaml", run: ["python3", "-c",
      "import yaml,sys; d=yaml.safe_load(open('packages/contracts/openapi.yaml')); assert d['openapi'].startswith('3.1'); print('openapi ok')"] },
  { when: "apps/api/package.json", run: ["npm", "--prefix", "apps/api", "run", "-s", "verify"] },
];

const failures = [];
for (const s of steps) {
  if (!existsSync(s.when)) continue;
  const r = spawnSync(s.run[0], s.run.slice(1), { encoding: "utf8" });
  if (r.status !== 0) failures.push(`${s.run.join(" ")} -> ${(r.stderr || r.stdout || "").trim().slice(-300)}`);
}

if (failures.length) {
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: "verify-stop: 'terminé' non atteint :\n- " + failures.join("\n- "),
  }));
} else {
  process.stdout.write(JSON.stringify({ decision: "approve" }));
}
