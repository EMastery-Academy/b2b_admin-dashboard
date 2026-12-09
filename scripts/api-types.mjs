// Generate TS types from both backends' OpenAPI specs (openapi/prod.json, openapi/b2b.json).
// Refresh the specs with: curl <backend>/openapi.json -o openapi/<kind>.json (local docker or prod).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

for (const kind of ["prod", "b2b"]) {
  const spec = `openapi/${kind}.json`;
  if (!existsSync(spec)) {
    console.warn(`skip ${kind}: ${spec} missing`);
    continue;
  }
  execFileSync("npx", ["openapi-typescript", spec, "-o", `src/types/openapi-${kind}.ts`], { stdio: "inherit" });
}
