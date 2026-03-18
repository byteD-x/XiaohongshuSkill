import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import type { InsightSummary, NoteDetail, NoteSummary, ToolInputMap, ToolName } from "../contracts.js";
import { ToolError } from "../errors.js";
import { XhsDatabase } from "../storage/database.js";
import { XiaohongshuClient } from "../automation/xhs-client.js";

type PublishPayload = ToolInputMap["xhs_prepare_publish_note"];
type CommentPayload = ToolInputMap["xhs_prepare_comment"];
type LikePayload = ToolInputMap["xhs_prepare_like_state"];

function nowIso(): string {
  return new Date().toISOString();
}

function expireAt(hours = 24): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function assertFileExists(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    throw new ToolError("VALIDATION_ERROR", `Local image file does not exist: ${filePath}`);
  }
}

function dedupeByUrl<T extends { url: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.url)) {
      return false;
    }

    seen.add(item.url);
    return true;
  });
}

function prefixOfTitle(title: string): string {
  const normalized = title.replace(/\s+/g, "");
  return normalized.slice(0, Math.min(6, normalized.length));
}

function computeInsights(notes: Array<NoteSummary | NoteDetail>): InsightSummary {
  const titlePrefixCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  const imageCountMap = new Map<number, number>();
  const visualPatterns = new Set<string>();
  let totalTitleLength = 0;

  for (const note of notes) {
    totalTitleLength += note.title.length;
    const prefix = prefixOfTitle(note.title);
    if (prefix) {
      titlePrefixCounts.set(prefix, (titlePrefixCounts.get(prefix) ?? 0) + 1);
    }

    for (const tag of note.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }

    const imageCount = note.imageCount ?? 0;
    imageCountMap.set(imageCount, (imageCountMap.get(imageCount) ?? 0) + 1);
    if (imageCount >= 6) {
      visualPatterns.add("multi-grid");
    } else if (imageCount >= 2) {
      visualPatterns.add("multi-image-story");
    } else if (imageCount === 1) {
      visualPatterns.add("single-cover");
    }
  }

  return {
    sampleCount: notes.length,
    averageTitleLength: notes.length ? Number((totalTitleLength / notes.length).toFixed(2)) : 0,
    topTitlePrefixes: [...titlePrefixCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([prefix]) => prefix),
    topTags: [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag, count]) => ({ tag, count })),
    topPostingHours: [],
    imageCountDistribution: [...imageCountMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([imageCount, count]) => ({ imageCount, count })),
    visualPatterns: [...visualPatterns],
  };
}

export class ToolService {
  constructor(
    private readonly db: XhsDatabase,
    private readonly client: XiaohongshuClient,
  ) {}

  async execute(toolName: ToolName, input: unknown): Promise<unknown> {
    switch (toolName) {
      case "xhs_open_auth_session": {
        const payload = input as ToolInputMap["xhs_open_auth_session"];
        return this.client.openAuthSession(payload.profileName ?? "default", payload.startUrl, payload.keepOpenMs);
      }
      case "xhs_check_auth_status": {
        const payload = input as ToolInputMap["xhs_check_auth_status"];
        return this.client.checkAuthStatus(payload.profileName ?? "default");
      }
      case "xhs_prepare_publish_note":
        return this.preparePublish(input as PublishPayload);
      case "xhs_confirm_publish_note":
        return this.confirmPublish((input as ToolInputMap["xhs_confirm_publish_note"]).previewId);
      case "xhs_search_notes": {
        const payload = input as ToolInputMap["xhs_search_notes"];
        return this.searchNotes(payload.profileName ?? "default", payload.query, payload.limit, payload.sort);
      }
      case "xhs_fetch_hot_feed": {
        const payload = input as ToolInputMap["xhs_fetch_hot_feed"];
        return this.fetchHotFeed(payload.profileName ?? "default", payload.limit);
      }
      case "xhs_get_note_detail": {
        const payload = input as ToolInputMap["xhs_get_note_detail"];
        return this.getNoteDetail(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl });
      }
      case "xhs_analyze_notes":
        return this.analyzeNotes(input as ToolInputMap["xhs_analyze_notes"]);
      case "xhs_prepare_comment":
        return this.prepareComment(input as CommentPayload);
      case "xhs_confirm_comment":
        return this.confirmComment((input as ToolInputMap["xhs_confirm_comment"]).previewId);
      case "xhs_prepare_like_state":
        return this.prepareLikeState(input as LikePayload);
      case "xhs_confirm_like_state":
        return this.confirmLikeState((input as ToolInputMap["xhs_confirm_like_state"]).previewId);
      case "xhs_publish_graphic_note":
        return this.publishGraphicNote(input as ToolInputMap["xhs_publish_graphic_note"]);
      case "xhs_research_topic": {
        const payload = input as ToolInputMap["xhs_research_topic"];
        return this.researchTopic(payload.profileName ?? "default", payload.topic, payload.sources, payload.limit);
      }
      case "xhs_engage_note":
        return this.engageNote(input as ToolInputMap["xhs_engage_note"]);
      default:
        throw new ToolError("UNSUPPORTED", `Unsupported tool: ${toolName satisfies never}`);
    }
  }

  private preparePublish(input: PublishPayload): { previewId: string; expiresAt: string; normalizedImages: { localCount: number; remoteCount: number; totalCount: number } } {
    for (const filePath of input.imagePaths ?? []) {
      assertFileExists(path.resolve(filePath));
    }

    const previewId = crypto.randomUUID();
    const expiresAt = expireAt();
    this.db.createPreview({
      id: previewId,
      type: "publish",
      payload: JSON.stringify(input),
      createdAt: nowIso(),
      expiresAt,
    });

    return {
      previewId,
      expiresAt,
      normalizedImages: {
        localCount: input.imagePaths?.length ?? 0,
        remoteCount: input.imageUrls?.length ?? 0,
        totalCount: (input.imagePaths?.length ?? 0) + (input.imageUrls?.length ?? 0),
      },
    };
  }

  private async confirmPublish(previewId: string): Promise<Record<string, unknown>> {
    const preview = this.requirePreview(previewId, "publish");
    const payload = JSON.parse(preview.payload) as PublishPayload;
    const imageFiles = await this.resolveImageFiles(payload.imagePaths ?? [], payload.imageUrls ?? []);
    const result = await this.client.publishNote(payload.profileName ?? "default", {
      title: payload.title,
      body: payload.body,
      imageFiles,
      tags: payload.tags,
    });
    this.db.markPreviewExecuted(previewId, nowIso());

    return {
      previewId,
      ...result,
    };
  }

  private async searchNotes(profileName: string, query: string, limit: number, sort: "general" | "latest" | "most_liked"): Promise<{ query: string; notes: NoteSummary[] }> {
    const notes = await this.client.searchNotes(profileName, query, limit, sort);
    this.db.upsertNotes(notes, nowIso());
    return { query, notes };
  }

  private async fetchHotFeed(profileName: string, limit: number): Promise<{ notes: NoteSummary[] }> {
    const notes = await this.client.fetchHotFeed(profileName, limit);
    this.db.upsertNotes(notes, nowIso());
    return { notes };
  }

  private async getNoteDetail(profileName: string, locator: { noteId?: string; noteUrl?: string }): Promise<NoteDetail> {
    const detail = await this.client.getNoteDetail(profileName, locator);
    const updatedAt = nowIso();
    this.db.upsertNotes([detail], updatedAt);
    this.db.replaceNoteImages(detail.url, detail.images, updatedAt);
    this.db.replaceComments(detail.url, detail.commentsPreview, updatedAt);
    return detail;
  }

  private async analyzeNotes(input: ToolInputMap["xhs_analyze_notes"]): Promise<{ notes: Array<NoteSummary | NoteDetail>; insights: InsightSummary }> {
    const profileName = input.profileName ?? "default";
    const collected: Array<NoteSummary | NoteDetail> = [];

    if (input.query) {
      for (const source of input.sourceModes) {
        if (source === "search") {
          collected.push(...await this.client.searchNotes(profileName, input.query, input.limit, "general"));
        } else {
          collected.push(...await this.client.fetchHotFeed(profileName, input.limit));
        }
      }
    }

    for (const noteUrl of input.noteUrls ?? []) {
      collected.push(await this.client.getNoteDetail(profileName, { noteUrl }));
    }

    for (const noteId of input.noteIds ?? []) {
      collected.push(await this.client.getNoteDetail(profileName, { noteId }));
    }

    const notes = dedupeByUrl(collected);
    this.db.upsertNotes(notes, nowIso());

    return {
      notes,
      insights: computeInsights(notes),
    };
  }

  private async prepareComment(input: CommentPayload): Promise<{ previewId: string; expiresAt: string; targetUrl: string; replyToCommentId?: string }> {
    const detail = await this.client.getNoteDetail(input.profileName ?? "default", { noteId: input.noteId, noteUrl: input.noteUrl });
    const previewId = crypto.randomUUID();
    const expiresAt = expireAt();
    this.db.createPreview({
      id: previewId,
      type: "comment",
      payload: JSON.stringify({ ...input, noteUrl: detail.url, noteId: detail.noteId }),
      createdAt: nowIso(),
      expiresAt,
    });

    return {
      previewId,
      expiresAt,
      targetUrl: detail.url,
      replyToCommentId: input.replyToCommentId,
    };
  }

  private async confirmComment(previewId: string): Promise<Record<string, unknown>> {
    const preview = this.requirePreview(previewId, "comment");
    const payload = JSON.parse(preview.payload) as CommentPayload;
    const result = await this.client.commentOnNote(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl }, payload.content, payload.replyToCommentId);
    this.db.markPreviewExecuted(previewId, nowIso());
    return {
      previewId,
      ...result,
    };
  }

  private async prepareLikeState(input: LikePayload): Promise<{ previewId: string; expiresAt: string; targetUrl: string; desiredState: "liked" | "unliked" }> {
    const detail = await this.client.getNoteDetail(input.profileName ?? "default", { noteId: input.noteId, noteUrl: input.noteUrl });
    const previewId = crypto.randomUUID();
    const expiresAt = expireAt();
    this.db.createPreview({
      id: previewId,
      type: "like_state",
      payload: JSON.stringify({ ...input, noteUrl: detail.url, noteId: detail.noteId }),
      createdAt: nowIso(),
      expiresAt,
    });

    return {
      previewId,
      expiresAt,
      targetUrl: detail.url,
      desiredState: input.desiredState,
    };
  }

  private async confirmLikeState(previewId: string): Promise<Record<string, unknown>> {
    const preview = this.requirePreview(previewId, "like_state");
    const payload = JSON.parse(preview.payload) as LikePayload;
    const result = await this.client.setLikeState(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl }, payload.desiredState);
    this.db.markPreviewExecuted(previewId, nowIso());
    return {
      previewId,
      ...result,
    };
  }

  private async publishGraphicNote(input: ToolInputMap["xhs_publish_graphic_note"]): Promise<Record<string, unknown>> {
    const preview = this.preparePublish(input);
    if (!input.confirm) {
      return {
        mode: "preview",
        ...preview,
      };
    }

    return {
      mode: "confirmed",
      ...await this.confirmPublish(preview.previewId),
    };
  }

  private async researchTopic(profileName: string, topic: string, sources: Array<"search" | "feed">, limit: number): Promise<{ topic: string; notes: NoteSummary[]; insights: InsightSummary }> {
    const collected: NoteSummary[] = [];
    if (sources.includes("search")) {
      collected.push(...await this.client.searchNotes(profileName, topic, limit, "general"));
    }
    if (sources.includes("feed")) {
      collected.push(...await this.client.fetchHotFeed(profileName, limit));
    }

    const notes = dedupeByUrl(collected).slice(0, limit * sources.length);
    this.db.upsertNotes(notes, nowIso());

    return {
      topic,
      notes,
      insights: computeInsights(notes),
    };
  }

  private async engageNote(input: ToolInputMap["xhs_engage_note"]): Promise<Record<string, unknown>> {
    if (input.action === "like" || input.action === "unlike") {
      const preview = await this.prepareLikeState({
        noteId: input.noteId,
        noteUrl: input.noteUrl,
        desiredState: input.action === "like" ? "liked" : "unliked",
        profileName: input.profileName,
      });
      if (!input.confirm) {
        return { mode: "preview", ...preview };
      }

      return { mode: "confirmed", ...await this.confirmLikeState(preview.previewId) };
    }

    const preview = await this.prepareComment({
      noteId: input.noteId,
      noteUrl: input.noteUrl,
      content: input.content!,
      replyToCommentId: input.action === "reply" ? input.replyToCommentId : undefined,
      profileName: input.profileName,
    });
    if (!input.confirm) {
      return { mode: "preview", ...preview };
    }

    return { mode: "confirmed", ...await this.confirmComment(preview.previewId) };
  }

  private requirePreview(id: string, expectedType: "publish" | "comment" | "like_state") {
    const preview = this.db.getPreview(id);
    if (!preview) {
      throw new ToolError("NOT_FOUND", `Preview not found: ${id}`);
    }
    if (preview.type !== expectedType) {
      throw new ToolError("VALIDATION_ERROR", `Preview ${id} is not a ${expectedType} preview.`);
    }
    if (preview.executedAt) {
      throw new ToolError("ACTION_BLOCKED", `Preview ${id} has already been executed.`);
    }
    if (Date.parse(preview.expiresAt) <= Date.now()) {
      throw new ToolError("ACTION_BLOCKED", `Preview ${id} has expired.`);
    }
    return preview;
  }

  private async resolveImageFiles(localImagePaths: string[], remoteImageUrls: string[]): Promise<string[]> {
    const resolvedLocal = localImagePaths.map((filePath) => path.resolve(filePath));
    for (const filePath of resolvedLocal) {
      assertFileExists(filePath);
    }
    const downloaded = await this.client.downloadRemoteImages(remoteImageUrls);
    return [...resolvedLocal, ...downloaded];
  }
}
