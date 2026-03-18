#!/usr/bin/env node

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [, , toolName, ...restArgs] = process.argv;

if (!toolName) {
  console.error("Usage: node xiaohongshu-operator/scripts/run-tool.mjs <tool-name> '<json-input>' | @input.json | --input-file input.json");
  process.exit(1);
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");
const cliPath = path.join(skillRoot, "runtime", "dist", "cli.js");

if (!fs.existsSync(cliPath)) {
  console.error(
    [
      "Unable to locate the bundled Xiaohongshu operator runtime.",
      `Checked CLI path: ${cliPath}`,
      "Run the installer first: npx xhs-skill install codex",
    ].join("\n"),
  );
  process.exit(1);
}

let cliArgs = [cliPath, "run", "--tool", toolName];
if (restArgs[0] === "--input-file") {
  if (!restArgs[1]) {
    console.error("Missing file path after --input-file");
    process.exit(1);
  }
  cliArgs = [...cliArgs, "--input-file", restArgs[1]];
} else if (restArgs[0]?.startsWith("@")) {
  cliArgs = [...cliArgs, "--input-file", restArgs[0].slice(1)];
} else {
  cliArgs = [...cliArgs, "--input", restArgs[0] ?? "{}"];
}

const child = spawn(
  process.execPath,
  cliArgs,
  {
    cwd: skillRoot,
    stdio: "inherit",
  },
);

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
