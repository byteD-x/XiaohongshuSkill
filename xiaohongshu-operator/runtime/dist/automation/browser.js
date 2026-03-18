import path from "node:path";
import { chromium } from "playwright-core";
import { ensureDirectories, profileDirectory } from "../config.js";
import { ToolError } from "../errors.js";
function buildLaunchOptions(config, profileName, headless) {
    const launchOptions = {
        headless,
        viewport: { width: 1440, height: 960 },
        args: ["--disable-blink-features=AutomationControlled"],
    };
    if (config.browserExecutablePath) {
        launchOptions.executablePath = config.browserExecutablePath;
    }
    else if (config.browserChannel) {
        launchOptions.channel = config.browserChannel;
    }
    else {
        throw new ToolError("UNSUPPORTED", "No browser executable found. Set XHS_BROWSER_PATH or XHS_BROWSER_CHANNEL.");
    }
    return {
        userDataDir: profileDirectory(config, profileName),
        launchOptions,
    };
}
export async function findFirstVisibleLocator(page, candidates, timeoutMs = 2_500) {
    for (const candidate of candidates) {
        const locator = page.locator(candidate).first();
        try {
            await locator.waitFor({ state: "visible", timeout: timeoutMs });
            return locator;
        }
        catch {
            continue;
        }
    }
    return null;
}
export async function fillTextLike(locator, value) {
    const tagName = await locator.evaluate((element) => element.tagName.toLowerCase());
    if (tagName === "textarea" || tagName === "input") {
        await locator.fill(value);
        return;
    }
    const isContentEditable = await locator.evaluate((element) => element.isContentEditable);
    if (isContentEditable) {
        await locator.click();
        await locator.evaluate((element, text) => {
            const htmlElement = element;
            htmlElement.focus();
            htmlElement.innerText = text;
            htmlElement.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
            htmlElement.dispatchEvent(new Event("change", { bubbles: true }));
        }, value);
        return;
    }
    throw new ToolError("DOM_CHANGED", "Unable to fill target field because it is neither input nor contenteditable.");
}
export class BrowserSessionManager {
    config;
    db;
    constructor(config, db) {
        this.config = config;
        this.db = db;
        ensureDirectories(config);
    }
    async withPage(options, handler) {
        const { userDataDir, launchOptions } = buildLaunchOptions(this.config, options.profileName, options.headless ?? this.config.headless);
        const context = await chromium.launchPersistentContext(userDataDir, launchOptions);
        const page = context.pages()[0] ?? await context.newPage();
        this.db.upsertProfile(options.profileName, userDataDir, new Date().toISOString());
        try {
            page.setDefaultTimeout(this.config.actionTimeoutMs);
            return await handler(page, context);
        }
        finally {
            await context.close();
        }
    }
    async openAuthSession(profileName, startUrl, keepOpenMs) {
        const { userDataDir, launchOptions } = buildLaunchOptions(this.config, profileName, false);
        const context = await chromium.launchPersistentContext(userDataDir, {
            ...launchOptions,
            viewport: null,
            args: [...(launchOptions.args ?? []), "--start-maximized"],
        });
        const page = context.pages()[0] ?? await context.newPage();
        this.db.upsertProfile(profileName, userDataDir, new Date().toISOString());
        try {
            await page.goto(startUrl, { waitUntil: "domcontentloaded" });
            await page.waitForTimeout(keepOpenMs);
            return {
                profileName,
                profileDir: userDataDir,
                startUrl,
                keepOpenMs,
            };
        }
        finally {
            await context.close();
        }
    }
}
export function normalizeTempPath(baseDir, fileName) {
    return path.join(baseDir, fileName.replace(/[^\w.-]+/g, "_"));
}
