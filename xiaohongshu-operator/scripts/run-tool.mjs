#!/usr/bin/env node

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [, , toolName, inputJson = "{}"] = process.argv;

if (!toolName) {
  console.error("Usage: node xiaohongshu-operator/scripts/run-tool.mjs <tool-name> '<json-input>'");
  process.exit(1);
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const explicitProjectRoot = process.env.XHS_SKILL_PROJECT_ROOT;
const fallbackRepoRoot = path.resolve(scriptDir, "..", "..");
const repoRoot = explicitProjectRoot ? path.resolve(explicitProjectRoot) : fallbackRepoRoot;
const cliPath = path.join(repoRoot, "src", "cli.ts");

if (!fs.existsSync(cliPath)) {
  console.error(
    [
      "Unable to locate the Xiaohongshu skill project root.",
      `Checked CLI path: ${cliPath}`,
      "If you copied only the skill folder, set XHS_SKILL_PROJECT_ROOT to the repository root before invoking this script.",
    ].join("\n"),
  );
  process.exit(1);
}

const child = spawn(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["run", "tool", "--", "run", "--tool", toolName, "--input", inputJson],
  {
    cwd: repoRoot,
    stdio: "inherit",
  },
);

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
