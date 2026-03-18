#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function parseArgs(argv) {
  const options = {
    target: "codex",
    dest: undefined,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === "install") {
      const next = argv[index + 1];
      if (next && !next.startsWith("--")) {
        options.target = next;
        index += 1;
      }
    } else if (current === "--target") {
      options.target = argv[index + 1] ?? options.target;
      index += 1;
    } else if (current === "--dest") {
      options.dest = argv[index + 1];
      index += 1;
    }
  }

  return options;
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function copyDirectory(source, destination) {
  fs.rmSync(destination, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const skillRoot = path.join(repoRoot, "xiaohongshu-operator");
const options = parseArgs(process.argv.slice(2));
const packagedRuntimeEntry = path.join(skillRoot, "runtime", "dist", "cli.js");

if (!["codex", "openclaw", "generic"].includes(options.target)) {
  console.error(`Unsupported install target: ${options.target}`);
  process.exit(1);
}

if (!fs.existsSync(packagedRuntimeEntry)) {
  run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "package:skill"], repoRoot);
}

const defaultCodexDest = path.join(os.homedir(), ".codex", "skills", "xiaohongshu-operator");
const defaultOpenClawDest = path.join(
  process.env.OPENCLAW_HOME ?? path.join(os.homedir(), ".openclaw"),
  "skills",
  "xiaohongshu-operator",
);
const defaultGenericDest = path.join(repoRoot, ".installed", "xiaohongshu-operator");
const destination = options.dest
  ? path.resolve(options.dest)
  : options.target === "codex"
    ? defaultCodexDest
    : options.target === "openclaw"
      ? defaultOpenClawDest
    : defaultGenericDest;

copyDirectory(skillRoot, destination);

const runtimeRoot = path.join(destination, "runtime");
run(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--omit=dev"], runtimeRoot);

const installSummary = {
  ok: true,
  target: options.target,
  installedSkillDir: destination,
  nextSteps: options.target === "codex"
    ? [
        "Restart Codex or open a new Codex session.",
        "Use $xiaohongshu-operator directly, or ask in Chinese such as 帮我发一条通勤穿搭的笔记.",
      ]
    : options.target === "openclaw"
      ? [
          "Restart OpenClaw or reload its local skills/tools.",
          "Point OpenClaw to this installed skill folder, or run scripts/start-http.mjs if it prefers HTTP tools.",
        ]
      : [
          "Use node runtime/dist/cli.js run --tool <tool-name> --input-file <file>.",
          "Or start node scripts/start-http.mjs for HTTP-based agents.",
        ],
};

fs.writeFileSync(
  path.join(destination, "install-summary.json"),
  `${JSON.stringify(installSummary, null, 2)}\n`,
  "utf8",
);

console.log(JSON.stringify(installSummary, null, 2));
