import fs from "node:fs/promises";
import crypto from "node:crypto";
import { URL } from "node:url";
import type { Page } from "playwright-core";

import type { NoteDetail, NoteSummary } from "../contracts.js";
import type { AppConfig } from "../config.js";
import { ToolError } from "../errors.js";
import { BrowserSessionManager, fillTextLike, findFirstVisibleLocator, normalizeTempPath } from "./browser.js";
import { parseNoteCards, parseNoteDetail, normalizeNoteId } from "./parsers.js";
import { extractNoteCardCandidates, extractNoteDetailSnapshot } from "./page-snapshots.js";
import { CREATE_PAGE_URLS, SELECTORS } from "./selectors.js";

function buildNoteUrl(noteIdOrUrl: { noteId?: string; noteUrl?: string }): string {
  if (noteIdOrUrl.noteUrl) {
    return noteIdOrUrl.noteUrl;
  }

  if (noteIdOrUrl.noteId) {
    return `https://www.xiaohongshu.com/explore/${noteIdOrUrl.noteId}`;
  }

  throw new ToolError("VALIDATION_ERROR", "Either noteId or noteUrl must be provided.");
}

async function safeGoto(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForLoadState("networkidle", { timeout: 8_000 });
  } catch {
    await page.waitForTimeout(2_000);
  }
}

export class XiaohongshuClient {
  constructor(
    private readonly sessions: BrowserSessionManager,
    private readonly config: AppConfig,
  ) {}

  async openAuthSession(profileName: string, startUrl: string, keepOpenMs: number): Promise<{ profileName: string; profileDir: string; startUrl: string; keepOpenMs: number }> {
    return this.sessions.openAuthSession(profileName, startUrl, keepOpenMs);
  }

  async checkAuthStatus(profileName: string): Promise<{ profileName: string; loggedIn: boolean; cookieCount: number; currentUrl: string }> {
    return this.sessions.withPage({ profileName }, async (page, context) => {
      await safeGoto(page, "https://www.xiaohongshu.com/explore");
      const cookies = await context.cookies();
      const cookieCount = cookies.filter((cookie) => cookie.domain.includes("xiaohongshu.com")).length;
      const loginRequired = await page.evaluate(() => {
        const bodyText = document.body?.innerText ?? "";
        return /登录|扫码登录|手机号登录/.test(bodyText);
      });

      return {
        profileName,
        loggedIn: cookieCount > 0 && !loginRequired,
        cookieCount,
        currentUrl: page.url(),
      };
    });
  }

  async searchNotes(profileName: string, query: string, limit: number, sort: "general" | "latest" | "most_liked"): Promise<NoteSummary[]> {
    const searchUrl = new URL("https://www.xiaohongshu.com/search_result");
    searchUrl.searchParams.set("keyword", query);
    searchUrl.searchParams.set("source", "web_explore_feed");
    if (sort !== "general") {
      searchUrl.searchParams.set("sort_by", sort);
    }

    return this.sessions.withPage({ profileName }, async (page) => {
      await safeGoto(page, searchUrl.toString());
      return (await this.extractNoteCards(page, "search")).slice(0, limit);
    });
  }

  async fetchHotFeed(profileName: string, limit: number): Promise<NoteSummary[]> {
    return this.sessions.withPage({ profileName }, async (page) => {
      await safeGoto(page, "https://www.xiaohongshu.com/explore");
      return (await this.extractNoteCards(page, "feed")).slice(0, limit);
    });
  }

  async getNoteDetail(profileName: string, locator: { noteId?: string; noteUrl?: string }): Promise<NoteDetail> {
    return this.sessions.withPage({ profileName }, async (page) => {
      await safeGoto(page, buildNoteUrl(locator));
      return this.extractNoteDetail(page);
    });
  }

  async publishNote(profileName: string, input: { title: string; body: string; imageFiles: string[]; tags?: string[] }): Promise<{ published: true; url: string; noteId?: string }> {
    return this.sessions.withPage({ profileName, headless: false }, async (page) => {
      let createPageLoaded = false;
      for (const createUrl of CREATE_PAGE_URLS) {
        try {
          await safeGoto(page, createUrl);
          const fileInput = await findFirstVisibleLocator(page, SELECTORS.imageFileInput, 3_000);
          if (fileInput) {
            createPageLoaded = true;
            break;
          }
        } catch {
          continue;
        }
      }

      if (!createPageLoaded) {
        throw new ToolError("DOM_CHANGED", "Unable to open Xiaohongshu publish page with the configured URLs.");
      }

      const fileInput = await findFirstVisibleLocator(page, SELECTORS.imageFileInput);
      if (!fileInput) {
        throw new ToolError("DOM_CHANGED", "Image upload input was not found on the publish page.");
      }
      await fileInput.setInputFiles(input.imageFiles);
      await page.waitForTimeout(3_000);

      const titleInput = await findFirstVisibleLocator(page, SELECTORS.titleInput);
      if (!titleInput) {
        throw new ToolError("DOM_CHANGED", "Title input was not found on the publish page.");
      }
      await fillTextLike(titleInput, input.title);

      const bodyInput = await findFirstVisibleLocator(page, SELECTORS.bodyInput);
      if (!bodyInput) {
        throw new ToolError("DOM_CHANGED", "Body input was not found on the publish page.");
      }

      const fullBody = input.tags?.length
        ? `${input.body}\n\n${input.tags.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)).join(" ")}`
        : input.body;
      await fillTextLike(bodyInput, fullBody);

      const publishButton = await findFirstVisibleLocator(page, SELECTORS.publishButton);
      if (!publishButton) {
        throw new ToolError("DOM_CHANGED", "Publish button was not found on the publish page.");
      }
      await publishButton.click();

      try {
        await page.waitForURL((url) => !url.toString().includes("/publish"), { timeout: 20_000 });
      } catch {
        await page.waitForTimeout(5_000);
      }

      const finalUrl = page.url();
      return {
        published: true,
        url: finalUrl,
        noteId: normalizeNoteId(finalUrl),
      };
    });
  }

  async commentOnNote(profileName: string, locator: { noteId?: string; noteUrl?: string }, content: string, replyToCommentId?: string): Promise<{ commented: true; url: string }> {
    return this.sessions.withPage({ profileName, headless: false }, async (page) => {
      await safeGoto(page, buildNoteUrl(locator));

      if (replyToCommentId) {
        const replyRoot = page.locator(`[data-comment-id="${replyToCommentId}"], [data-id="${replyToCommentId}"]`).first();
        if (await replyRoot.count()) {
          const replyButton = replyRoot.locator('button:has-text("回复"), [role="button"]:has-text("回复")').first();
          if (await replyButton.count()) {
            await replyButton.click();
          }
        } else {
          throw new ToolError("NOT_FOUND", `Reply target comment was not found: ${replyToCommentId}`);
        }
      }

      const input = await findFirstVisibleLocator(page, SELECTORS.commentInput);
      if (!input) {
        throw new ToolError("DOM_CHANGED", "Comment input was not found.");
      }
      await fillTextLike(input, content);

      const sendButton = await findFirstVisibleLocator(page, SELECTORS.commentSendButton);
      if (!sendButton) {
        throw new ToolError("DOM_CHANGED", "Comment send button was not found.");
      }
      await sendButton.click();
      await page.waitForTimeout(2_000);

      return {
        commented: true,
        url: page.url(),
      };
    });
  }

  async setLikeState(profileName: string, locator: { noteId?: string; noteUrl?: string }, desiredState: "liked" | "unliked"): Promise<{ applied: true; url: string; desiredState: "liked" | "unliked" }> {
    return this.sessions.withPage({ profileName, headless: false }, async (page) => {
      await safeGoto(page, buildNoteUrl(locator));
      const likeButton = await findFirstVisibleLocator(page, SELECTORS.likeButton);
      if (!likeButton) {
        throw new ToolError("DOM_CHANGED", "Like button was not found.");
      }

      const currentState = await likeButton.evaluate((element) => {
        const html = element as HTMLElement;
        const text = html.innerText || html.getAttribute("aria-label") || "";
        const className = html.className?.toString() ?? "";
        const ariaPressed = html.getAttribute("aria-pressed");
        if (ariaPressed === "true") {
          return "liked";
        }
        if (ariaPressed === "false") {
          return "unliked";
        }
        if (/已赞|取消赞/.test(text) || /liked|active|is-active/.test(className)) {
          return "liked";
        }
        return "unliked";
      });

      if (currentState !== desiredState) {
        await likeButton.click();
        await page.waitForTimeout(1_500);
      }

      return {
        applied: true,
        url: page.url(),
        desiredState,
      };
    });
  }

  async downloadRemoteImages(imageUrls: string[]): Promise<string[]> {
    if (!imageUrls.length) {
      return [];
    }

    const outputFiles: string[] = [];
    await fs.mkdir(this.config.tempDir, { recursive: true });

    for (const rawUrl of imageUrls) {
      const url = new URL(rawUrl);
      if (!["http:", "https:"].includes(url.protocol)) {
        throw new ToolError("VALIDATION_ERROR", `Unsupported image URL protocol: ${url.protocol}`);
      }

      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0",
        },
      });
      if (!response.ok) {
        throw new ToolError("NETWORK_ERROR", `Failed to download remote image: ${rawUrl}`, { status: response.status });
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.startsWith("image/")) {
        throw new ToolError("VALIDATION_ERROR", `Remote URL is not an image: ${rawUrl}`, { contentType });
      }

      const arrayBuffer = await response.arrayBuffer();
      const sizeBytes = arrayBuffer.byteLength;
      if (sizeBytes > 15 * 1024 * 1024) {
        throw new ToolError("VALIDATION_ERROR", `Remote image is larger than 15MB: ${rawUrl}`, { sizeBytes });
      }

      const ext = contentType.split("/")[1]?.split(";")[0] ?? "jpg";
      const fileName = `${crypto.createHash("sha1").update(rawUrl).digest("hex")}.${ext}`;
      const localPath = normalizeTempPath(this.config.tempDir, fileName);
      await fs.writeFile(localPath, Buffer.from(arrayBuffer));
      outputFiles.push(localPath);
    }

    return outputFiles;
  }

  private async extractNoteCards(page: Page, source: "search" | "feed"): Promise<NoteSummary[]> {
    const candidates = await extractNoteCardCandidates(page);
    return parseNoteCards(candidates, source);
  }

  private async extractNoteDetail(page: Page): Promise<NoteDetail> {
    const snapshot = await extractNoteDetailSnapshot(page);
    return parseNoteDetail(snapshot);
  }
}
