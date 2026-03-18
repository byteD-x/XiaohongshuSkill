import type { Page } from "playwright-core";

import type { NoteCardCandidate, NoteDetailSnapshot } from "./parsers.js";

export async function extractNoteCardCandidates(page: Page): Promise<NoteCardCandidate[]> {
  return page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/explore/"], a[href*="/discovery/item/"]'));
    const baseUrl = window.location.protocol === "http:" || window.location.protocol === "https:"
      ? window.location.origin
      : "https://www.xiaohongshu.com";
    return anchors.map((anchor) => {
      const href = anchor.getAttribute("href");
      const url = href ? new URL(href, baseUrl).toString() : "";
      const container = anchor.closest("section, article, div, li") ?? anchor;
      const containerText = (container.textContent ?? anchor.textContent ?? "").replace(/\s+/g, " ").trim();
      const titleNode = container.querySelector('h1, h2, h3, [class*="title"], [data-testid*="title"]');
      const authorNode = container.querySelector('a[href*="/user/profile"], [class*="author"], [data-testid*="author"]');

      return {
        url,
        title: titleNode?.textContent?.trim() ?? anchor.getAttribute("title") ?? undefined,
        imageAlt: anchor.querySelector("img")?.getAttribute("alt") ?? undefined,
        author: authorNode?.textContent?.trim() ?? undefined,
        excerpt: containerText,
        tags: Array.from(new Set((containerText.match(/#([^\s#]+)/g) ?? []).map((tag) => tag.slice(1)))),
        metricsText: containerText,
        imageCount: container.querySelectorAll("img").length,
      };
    });
  });
}

export async function extractNoteDetailSnapshot(page: Page): Promise<NoteDetailSnapshot> {
  return page.evaluate(() => {
    const title = document.querySelector("h1, [class*='title']")?.textContent?.trim()
      || document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content
      || document.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content
      || document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.content
      || document.querySelector('[class*="desc"], [class*="content"], article')?.textContent
      || "";
    const visibleText = document.body?.innerText?.replace(/\s+/g, " ").trim() ?? "";
    const images = Array.from(document.querySelectorAll("img")).map((image) => ({
      url: (image as HTMLImageElement).currentSrc || (image as HTMLImageElement).src,
      width: (image as HTMLImageElement).naturalWidth || undefined,
      height: (image as HTMLImageElement).naturalHeight || undefined,
    }));
    const commentsPreview = Array.from(document.querySelectorAll('[data-comment-id], [class*="comment"], section, li'))
      .reduce<Array<{ commentId?: string; author?: string; content: string }>>((acc, element) => {
        const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!text || text.length < 3) {
          return acc;
        }
        acc.push({
          commentId: (element as HTMLElement).dataset.commentId,
          author: element.querySelector('a[href*="/user/profile"], a, span')?.textContent?.trim() ?? undefined,
          content: text,
        });
        return acc;
      }, []);

    return {
      url: window.location.href,
      title,
      description,
      visibleText,
      author: document.querySelector('a[href*="/user/profile"], [class*="author"]')?.textContent?.trim() ?? undefined,
      images,
      commentsPreview,
    };
  });
}
