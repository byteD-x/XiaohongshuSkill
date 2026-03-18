#!/usr/bin/env node

import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const [, , command, ...restArgs] = process.argv;

function runNodeScript(relativeScriptPath, args) {
  const result = spawnSync(
    process.execPath,
    [path.join(repoRoot, relativeScriptPath), ...args],
    {
      cwd: repoRoot,
      stdio: "inherit",
    },
  );

  process.exit(result.status ?? 1);
}

switch (command) {
  case "install":
    runNodeScript("scripts/install-agent-skill.mjs", ["install", ...restArgs]);
    break;
  case "package":
    runNodeScript("scripts/prepare-skill-runtime.mjs", restArgs);
    break;
  default:
    console.error("Usage: xhs-skill install <codex|openclaw|generic> [--dest <dir>] | xhs-skill package");
    process.exit(1);
}
