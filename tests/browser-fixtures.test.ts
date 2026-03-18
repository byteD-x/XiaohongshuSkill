import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { resolveConfig } from "../src/config.js";
import { extractNoteCardCandidates, extractNoteDetailSnapshot } from "../src/automation/page-snapshots.js";
import { parseNoteCards, parseNoteDetail } from "../src/automation/parsers.js";

const config = resolveConfig();
const canLaunchBrowser = Boolean(config.browserExecutablePath || config.browserChannel);
const browserSuite = canLaunchBrowser ? describe : describe.skip;

let browser: Browser | undefined;

beforeAll(async () => {
  if (!canLaunchBrowser) {
    return;
  }

  browser = await chromium.launch({
    headless: true,
    executablePath: config.browserExecutablePath,
    channel: config.browserExecutablePath ? undefined : config.browserChannel,
  });
});

afterAll(async () => {
  await browser?.close();
});

browserSuite("browser fixtures", () => {
  test("parses note cards from fixture HTML", async () => {
    const page = await browser!.newPage();
    await page.goto(`data:text/html;charset=utf-8,${encodeURIComponent(`
      <html>
        <body>
          <section>
            <a href="/explore/fixture123" title="春日穿搭模板">
              <img alt="春日穿搭模板" src="https://img.example.com/cover.jpg" />
              <span class="author">小红薯A</span>
              <span>春日穿搭模板 #春季穿搭 点赞 2.4万 评论 120 收藏 88</span>
            </a>
          </section>
        </body>
      </html>
    `)}`);

    const candidates = await extractNoteCardCandidates(page);
    const notes = parseNoteCards(candidates, "search");
    expect(notes).toHaveLength(1);
    expect(notes[0]?.likeCount).toBe(24000);
    expect(notes[0]?.tags).toEqual(["春季穿搭"]);
    await page.close();
  });

  test("parses note detail from fixture HTML", async () => {
    const page = await browser!.newPage();
    await page.goto(`data:text/html;charset=utf-8,${encodeURIComponent(`
      <html>
        <head>
          <title>详情页</title>
          <meta name="description" content="一套舒服的通勤穿搭 #通勤穿搭 #春季穿搭" />
        </head>
        <body>
          <h1>一套舒服的通勤穿搭</h1>
          <a href="/user/profile/tester">作者B</a>
          <img src="https://img.example.com/1.jpg" />
          <section data-comment-id="comment1">用户甲 很实用</section>
        </body>
      </html>
    `)}`);

    const snapshot = await extractNoteDetailSnapshot(page);
    const detail = parseNoteDetail(snapshot);
    expect(detail.title).toBe("一套舒服的通勤穿搭");
    expect(detail.tags).toEqual(["通勤穿搭", "春季穿搭"]);
    expect(detail.images).toHaveLength(1);
    expect(detail.commentsPreview).toHaveLength(1);
    await page.close();
  });
});
