import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

import type { ImagePlan, NoteSummary, TopicPlaybook } from "../contracts.js";

export interface PreviewRecord {
  id: string;
  type: "publish" | "comment" | "like_state";
  payload: string;
  createdAt: string;
  expiresAt: string;
  executedAt: string | null;
}

export interface ActionRunRecord {
  id: string;
  toolName: string;
  status: "success" | "error";
  requestJson: string;
  responseJson: string;
  createdAt: string;
}

export interface CreatePreviewInput {
  id: string;
  type: PreviewRecord["type"];
  payload: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredImagePlaybook {
  topic: string;
  aspect?: string;
  plan: ImagePlan;
  updatedAt: string;
}

export interface GrowthFeedbackRecord {
  noteUrl: string;
  noteId?: string;
  topic?: string;
  window: "immediate" | "24h";
  metrics: Record<string, unknown>;
  outcome?: Record<string, unknown>;
  createdAt: string;
}

function aspectKey(aspect?: string): string {
  return aspect ?? "";
}

export class XhsDatabase {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.initialize();
  }

  close(): void {
    this.db.close();
  }

  private initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        profile_name TEXT PRIMARY KEY,
        profile_dir TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS previews (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        executed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS notes (
        url TEXT PRIMARY KEY,
        note_id TEXT,
        source TEXT NOT NULL,
        title TEXT NOT NULL,
        author TEXT,
        excerpt TEXT,
        tags_json TEXT NOT NULL,
        like_count INTEGER,
        comment_count INTEGER,
        collect_count INTEGER,
        image_count INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS note_metrics_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_url TEXT NOT NULL,
        like_count INTEGER,
        comment_count INTEGER,
        collect_count INTEGER,
        captured_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS note_images (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_url TEXT NOT NULL,
        image_url TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_url TEXT NOT NULL,
        comment_id TEXT,
        author TEXT,
        content TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS action_runs (
        id TEXT PRIMARY KEY,
        tool_name TEXT NOT NULL,
        status TEXT NOT NULL,
        request_json TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS topic_playbooks (
        topic TEXT NOT NULL,
        aspect TEXT NOT NULL,
        playbook_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (topic, aspect)
      );

      CREATE TABLE IF NOT EXISTS image_playbooks (
        topic TEXT NOT NULL,
        aspect TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (topic, aspect)
      );

      CREATE TABLE IF NOT EXISTS growth_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        note_url TEXT NOT NULL,
        note_id TEXT,
        topic TEXT,
        window TEXT NOT NULL,
        metrics_json TEXT NOT NULL,
        outcome_json TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  upsertProfile(profileName: string, profileDir: string, updatedAt: string): void {
    this.db.prepare(`
      INSERT INTO profiles (profile_name, profile_dir, updated_at)
      VALUES (@profileName, @profileDir, @updatedAt)
      ON CONFLICT(profile_name) DO UPDATE SET
        profile_dir = excluded.profile_dir,
        updated_at = excluded.updated_at
    `).run({ profileName, profileDir, updatedAt });
  }

  createPreview(input: CreatePreviewInput): void {
    this.db.prepare(`
      INSERT INTO previews (id, type, payload, created_at, expires_at)
      VALUES (@id, @type, @payload, @createdAt, @expiresAt)
    `).run(input);
  }

  getPreview(id: string): PreviewRecord | undefined {
    const row = this.db.prepare(`
      SELECT
        id,
        type,
        payload,
        created_at as createdAt,
        expires_at as expiresAt,
        executed_at as executedAt
      FROM previews
      WHERE id = ?
    `).get(id) as PreviewRecord | undefined;

    return row;
  }

  markPreviewExecuted(id: string, executedAt: string): void {
    this.db.prepare(`
      UPDATE previews
      SET executed_at = @executedAt
      WHERE id = @id
    `).run({ id, executedAt });
  }

  upsertNotes(notes: NoteSummary[], updatedAt: string): void {
    const insert = this.db.prepare(`
      INSERT INTO notes (
        url, note_id, source, title, author, excerpt, tags_json,
        like_count, comment_count, collect_count, image_count, updated_at
      )
      VALUES (
        @url, @noteId, @source, @title, @author, @excerpt, @tagsJson,
        @likeCount, @commentCount, @collectCount, @imageCount, @updatedAt
      )
      ON CONFLICT(url) DO UPDATE SET
        note_id = excluded.note_id,
        source = excluded.source,
        title = excluded.title,
        author = excluded.author,
        excerpt = excluded.excerpt,
        tags_json = excluded.tags_json,
        like_count = excluded.like_count,
        comment_count = excluded.comment_count,
        collect_count = excluded.collect_count,
        image_count = excluded.image_count,
        updated_at = excluded.updated_at
    `);
    const metricsInsert = this.db.prepare(`
      INSERT INTO note_metrics_snapshots (
        note_url, like_count, comment_count, collect_count, captured_at
      )
      VALUES (@noteUrl, @likeCount, @commentCount, @collectCount, @capturedAt)
    `);

    const transaction = this.db.transaction((items: NoteSummary[]) => {
      for (const note of items) {
        insert.run({
          url: note.url,
          noteId: note.noteId ?? null,
          source: note.source,
          title: note.title,
          author: note.author ?? null,
          excerpt: note.excerpt ?? null,
          tagsJson: JSON.stringify(note.tags),
          likeCount: note.likeCount ?? null,
          commentCount: note.commentCount ?? null,
          collectCount: note.collectCount ?? null,
          imageCount: note.imageCount ?? null,
          updatedAt,
        });
        metricsInsert.run({
          noteUrl: note.url,
          likeCount: note.likeCount ?? null,
          commentCount: note.commentCount ?? null,
          collectCount: note.collectCount ?? null,
          capturedAt: updatedAt,
        });
      }
    });

    transaction(notes);
  }

  replaceNoteImages(noteUrl: string, images: Array<{ url: string; width?: number; height?: number }>, updatedAt: string): void {
    const remove = this.db.prepare("DELETE FROM note_images WHERE note_url = ?");
    const insert = this.db.prepare(`
      INSERT INTO note_images (note_url, image_url, width, height, updated_at)
      VALUES (@noteUrl, @imageUrl, @width, @height, @updatedAt)
    `);

    const transaction = this.db.transaction(() => {
      remove.run(noteUrl);
      for (const image of images) {
        insert.run({
          noteUrl,
          imageUrl: image.url,
          width: image.width ?? null,
          height: image.height ?? null,
          updatedAt,
        });
      }
    });

    transaction();
  }

  replaceComments(noteUrl: string, comments: Array<{ commentId?: string; author?: string; content: string }>, updatedAt: string): void {
    const remove = this.db.prepare("DELETE FROM comments WHERE note_url = ?");
    const insert = this.db.prepare(`
      INSERT INTO comments (note_url, comment_id, author, content, updated_at)
      VALUES (@noteUrl, @commentId, @author, @content, @updatedAt)
    `);

    const transaction = this.db.transaction(() => {
      remove.run(noteUrl);
      for (const comment of comments) {
        insert.run({
          noteUrl,
          commentId: comment.commentId ?? null,
          author: comment.author ?? null,
          content: comment.content,
          updatedAt,
        });
      }
    });

    transaction();
  }

  insertActionRun(record: ActionRunRecord): void {
    this.db.prepare(`
      INSERT INTO action_runs (id, tool_name, status, request_json, response_json, created_at)
      VALUES (@id, @toolName, @status, @requestJson, @responseJson, @createdAt)
    `).run(record);
  }

  upsertTopicPlaybook(playbook: TopicPlaybook): void {
    this.db.prepare(`
      INSERT INTO topic_playbooks (topic, aspect, playbook_json, updated_at)
      VALUES (@topic, @aspect, @playbookJson, @updatedAt)
      ON CONFLICT(topic, aspect) DO UPDATE SET
        playbook_json = excluded.playbook_json,
        updated_at = excluded.updated_at
    `).run({
      topic: playbook.topic,
      aspect: aspectKey(playbook.aspect),
      playbookJson: JSON.stringify(playbook),
      updatedAt: playbook.updatedAt,
    });
  }

  getTopicPlaybook(topic: string, aspect?: string): TopicPlaybook | undefined {
    const row = this.db.prepare(`
      SELECT playbook_json as playbookJson
      FROM topic_playbooks
      WHERE topic = @topic AND aspect = @aspect
    `).get({
      topic,
      aspect: aspectKey(aspect),
    }) as { playbookJson: string } | undefined;

    return row ? JSON.parse(row.playbookJson) as TopicPlaybook : undefined;
  }

  upsertImagePlaybook(record: StoredImagePlaybook): void {
    this.db.prepare(`
      INSERT INTO image_playbooks (topic, aspect, plan_json, updated_at)
      VALUES (@topic, @aspect, @planJson, @updatedAt)
      ON CONFLICT(topic, aspect) DO UPDATE SET
        plan_json = excluded.plan_json,
        updated_at = excluded.updated_at
    `).run({
      topic: record.topic,
      aspect: aspectKey(record.aspect),
      planJson: JSON.stringify(record.plan),
      updatedAt: record.updatedAt,
    });
  }

  getImagePlaybook(topic: string, aspect?: string): StoredImagePlaybook | undefined {
    const row = this.db.prepare(`
      SELECT plan_json as planJson, updated_at as updatedAt
      FROM image_playbooks
      WHERE topic = @topic AND aspect = @aspect
    `).get({
      topic,
      aspect: aspectKey(aspect),
    }) as { planJson: string; updatedAt: string } | undefined;

    if (!row) {
      return undefined;
    }

    return {
      topic,
      aspect,
      plan: JSON.parse(row.planJson) as ImagePlan,
      updatedAt: row.updatedAt,
    };
  }

  insertGrowthFeedback(record: GrowthFeedbackRecord): void {
    this.db.prepare(`
      INSERT INTO growth_feedback (
        note_url,
        note_id,
        topic,
        window,
        metrics_json,
        outcome_json,
        created_at
      )
      VALUES (
        @noteUrl,
        @noteId,
        @topic,
        @window,
        @metricsJson,
        @outcomeJson,
        @createdAt
      )
    `).run({
      noteUrl: record.noteUrl,
      noteId: record.noteId ?? null,
      topic: record.topic ?? null,
      window: record.window,
      metricsJson: JSON.stringify(record.metrics),
      outcomeJson: record.outcome ? JSON.stringify(record.outcome) : null,
      createdAt: record.createdAt,
    });
  }
}
