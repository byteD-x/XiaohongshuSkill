import path from "node:path";
import fs from "node:fs";
const WINDOWS_BROWSER_CANDIDATES = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];
function firstExistingPath(candidates) {
    return candidates.find((candidate) => fs.existsSync(candidate));
}
function toBool(value, fallback) {
    if (value === undefined) {
        return fallback;
    }
    return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}
export function resolveConfig(cwd = process.cwd()) {
    const dataDir = process.env.XHS_DATA_DIR ?? path.join(cwd, ".data");
    const tempDir = process.env.XHS_TEMP_DIR ?? path.join(cwd, ".temp");
    const profilesDir = process.env.XHS_PROFILES_DIR ?? path.join(dataDir, "profiles");
    const dbPath = process.env.XHS_DB_PATH ?? path.join(dataDir, "xiaohongshu.db");
    const browserExecutablePath = process.env.XHS_BROWSER_PATH ?? firstExistingPath(WINDOWS_BROWSER_CANDIDATES);
    const browserChannel = process.env.XHS_BROWSER_CHANNEL;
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
export function ensureDirectories(config) {
    for (const target of [config.dataDir, config.tempDir, config.profilesDir, path.dirname(config.dbPath)]) {
        fs.mkdirSync(target, { recursive: true });
    }
}
export function profileDirectory(config, profileName) {
    return path.join(config.profilesDir, profileName);
}
export function inspectBrowserSetup(config) {
    return {
        available: Boolean(config.browserExecutablePath || config.browserChannel),
        executablePath: config.browserExecutablePath,
        channel: config.browserChannel,
        checkedCandidates: WINDOWS_BROWSER_CANDIDATES,
    };
}
