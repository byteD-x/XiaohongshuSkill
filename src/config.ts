import path from "node:path";
import fs from "node:fs";

export interface AppConfig {
  dataDir: string;
  dbPath: string;
  tempDir: string;
  profilesDir: string;
  browserExecutablePath?: string;
  browserChannel?: "chrome" | "msedge";
  headless: boolean;
  actionTimeoutMs: number;
}

const WINDOWS_BROWSER_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

function firstExistingPath(candidates: string[]): string | undefined {
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function toBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }

  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export function resolveConfig(cwd = process.cwd()): AppConfig {
  const dataDir = process.env.XHS_DATA_DIR ?? path.join(cwd, ".data");
  const tempDir = process.env.XHS_TEMP_DIR ?? path.join(cwd, ".temp");
  const profilesDir = process.env.XHS_PROFILES_DIR ?? path.join(dataDir, "profiles");
  const dbPath = process.env.XHS_DB_PATH ?? path.join(dataDir, "xiaohongshu.db");
  const browserExecutablePath = process.env.XHS_BROWSER_PATH ?? firstExistingPath(WINDOWS_BROWSER_CANDIDATES);
  const browserChannel = process.env.XHS_BROWSER_CHANNEL as AppConfig["browserChannel"] | undefined;

  return {
    dataDir,
    dbPath,
    tempDir,
    profilesDir,
    browserExecutablePath,
    browserChannel,
    headless: toBool(process.env.XHS_HEADLESS, false),
    actionTimeoutMs: Number(process.env.XHS_ACTION_TIMEOUT_MS ?? 45_000),
  };
}

export function ensureDirectories(config: AppConfig): void {
  for (const target of [config.dataDir, config.tempDir, config.profilesDir, path.dirname(config.dbPath)]) {
    fs.mkdirSync(target, { recursive: true });
  }
}

export function profileDirectory(config: AppConfig, profileName: string): string {
  return path.join(config.profilesDir, profileName);
}

export function inspectBrowserSetup(config: AppConfig): {
  available: boolean;
  executablePath?: string;
  channel?: AppConfig["browserChannel"];
  checkedCandidates: string[];
} {
  return {
    available: Boolean(config.browserExecutablePath || config.browserChannel),
    executablePath: config.browserExecutablePath,
    channel: config.browserChannel,
    checkedCandidates: WINDOWS_BROWSER_CANDIDATES,
  };
}
