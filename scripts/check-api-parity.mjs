// Every endpoint the dashboard calls (listed in src/lib/api/endpoints.json) must exist with the same
// method in both backend specs, until the cutover retires the prod backend. Exits 1 on a gap.
import { existsSync, readFileSync } from "node:fs";

const endpoints = JSON.parse(readFileSync("src/lib/api/endpoints.json", "utf8"));
const specs = Object.fromEntries(
  ["prod", "b2b"].filter((k) => existsSync(`openapi/${k}.json`)).map((k) => [k, JSON.parse(readFileSync(`openapi/${k}.json`, "utf8"))]),
);
if (Object.keys(specs).length < 2) {
  console.warn("api:parity needs openapi/prod.json and openapi/b2b.json; skipping");
  process.exit(0);
}

let gaps = 0;
let known = 0;
for (const { method, path, only, gap } of endpoints.endpoints) {
  for (const [kind, spec] of Object.entries(specs)) {
    if (only && only !== kind) continue;
    const op = spec.paths?.[`/api/v1/${path}`]?.[method.toLowerCase()];
    if (op) {
      if (gap === kind) console.warn(`gap closed on ${kind}: ${method} /api/v1/${path} (drop "gap" from endpoints.json)`);
      continue;
    }
    if (gap === kind) {
      console.warn(`known gap on ${kind}: ${method} /api/v1/${path}`);
      known++;
    } else {
      console.error(`missing on ${kind}: ${method} /api/v1/${path}`);
      gaps++;
    }
  }
}
console.log(gaps ? `${gaps} gap(s)` : `parity ok (${endpoints.endpoints.length} endpoints, ${known} known gap(s))`);
process.exit(gaps ? 1 : 0);
