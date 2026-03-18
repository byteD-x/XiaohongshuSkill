import path from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright-core";

import { ensureDirectories, profileDirectory, type AppConfig } from "../config.js";
import { ToolError } from "../errors.js";
import { XhsDatabase } from "../storage/database.js";

export interface WithPageOptions {
  profileName: string;
  headless?: boolean;
}

function buildLaunchOptions(config: AppConfig, profileName: string, headless: boolean) {
  const launchOptions: Parameters<typeof chromium.launchPersistentContext>[1] = {
    headless,
    viewport: { width: 1440, height: 960 },
    args: ["--disable-blink-features=AutomationControlled"],
  };

  if (config.browserExecutablePath) {
    launchOptions.executablePath = config.browserExecutablePath;
  } else if (config.browserChannel) {
    launchOptions.channel = config.browserChannel;
  } else {
    throw new ToolError("UNSUPPORTED", "No browser executable found. Set XHS_BROWSER_PATH or XHS_BROWSER_CHANNEL.");
  }

  return {
    userDataDir: profileDirectory(config, profileName),
    launchOptions,
  };
}

export async function findFirstVisibleLocator(page: Page, candidates: string[], timeoutMs = 2_500): Promise<Locator | null> {
  for (const candidate of candidates) {
    const locator = page.locator(candidate).first();
    try {
      await locator.waitFor({ state: "visible", timeout: timeoutMs });
      return locator;
    } catch {
      continue;
    }
  }

  return null;
}

export async function fillTextLike(locator: Locator, value: string): Promise<void> {
  const tagName = await locator.evaluate((element) => element.tagName.toLowerCase());

  if (tagName === "textarea" || tagName === "input") {
    await locator.fill(value);
    return;
  }

  const isContentEditable = await locator.evaluate((element) => (element as HTMLElement).isContentEditable);
  if (isContentEditable) {
    await locator.click();
    await locator.evaluate((element, text) => {
      const htmlElement = element as HTMLElement;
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
  constructor(
    private readonly config: AppConfig,
    private readonly db: XhsDatabase,
  ) {
    ensureDirectories(config);
  }

  async withPage<T>(options: WithPageOptions, handler: (page: Page, context: BrowserContext) => Promise<T>): Promise<T> {
    const { userDataDir, launchOptions } = buildLaunchOptions(this.config, options.profileName, options.headless ?? this.config.headless);
    const context = await chromium.launchPersistentContext(userDataDir, launchOptions);
    const page = context.pages()[0] ?? await context.newPage();

    this.db.upsertProfile(options.profileName, userDataDir, new Date().toISOString());

    try {
      page.setDefaultTimeout(this.config.actionTimeoutMs);
      return await handler(page, context);
    } finally {
      await context.close();
    }
  }

  async openAuthSession(profileName: string, startUrl: string, keepOpenMs: number): Promise<{ profileName: string; profileDir: string; startUrl: string; keepOpenMs: number }> {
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
    } finally {
      await context.close();
    }
  }
}

export function normalizeTempPath(baseDir: string, fileName: string): string {
  return path.join(baseDir, fileName.replace(/[^\w.-]+/g, "_"));
}

