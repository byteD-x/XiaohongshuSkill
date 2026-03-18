import { z } from "zod";

const profileNameSchema = z.string().trim().min(1).max(64).default("default");
const positiveLimitSchema = z.int().min(1).max(50).default(10);
const imagePathSchema = z.string().trim().min(1);
const imageUrlSchema = z.url();
const topicSchema = z.string().trim().min(1).max(120);
const noteLocatorSchema = z.object({
  noteId: z.string().trim().min(1).optional(),
  noteUrl: z.url().optional(),
}).refine((value) => value.noteId || value.noteUrl, {
  message: "Either noteId or noteUrl is required",
});

const publishInputBaseSchema = z.object({
  title: z.string().trim().min(1).max(40),
  body: z.string().trim().min(1).max(2_000),
  imagePaths: z.array(imagePathSchema).max(12).optional(),
  imageUrls: z.array(imageUrlSchema).max(12).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
  profileName: profileNameSchema.optional(),
}).refine((value) => (value.imagePaths?.length ?? 0) + (value.imageUrls?.length ?? 0) > 0, {
  message: "At least one image path or image URL is required",
});

export const toolInputSchemas = {
  xhs_open_auth_session: z.object({
    profileName: profileNameSchema.optional(),
    keepOpenMs: z.int().min(30_000).max(900_000).default(180_000),
    startUrl: z.url().default("https://www.xiaohongshu.com/explore"),
  }),
  xhs_check_auth_status: z.object({
    profileName: profileNameSchema.optional(),
  }),
  xhs_prepare_publish_note: publishInputBaseSchema,
  xhs_confirm_publish_note: z.object({
    previewId: z.uuid(),
  }),
  xhs_search_notes: z.object({
    query: z.string().trim().min(1).max(100),
    sort: z.enum(["general", "latest", "most_liked"]).default("general"),
    limit: positiveLimitSchema,
    profileName: profileNameSchema.optional(),
  }),
  xhs_fetch_hot_feed: z.object({
    limit: positiveLimitSchema,
    profileName: profileNameSchema.optional(),
  }),
  xhs_get_note_detail: noteLocatorSchema.extend({
    profileName: profileNameSchema.optional(),
  }),
  xhs_analyze_notes: z.object({
    query: z.string().trim().min(1).max(100).optional(),
    noteIds: z.array(z.string().trim().min(1)).max(20).optional(),
    noteUrls: z.array(z.url()).max(20).optional(),
    sourceModes: z.array(z.enum(["search", "feed"])).min(1).max(2).default(["search"]),
    limit: positiveLimitSchema,
    profileName: profileNameSchema.optional(),
  }).refine((value) => value.query || value.noteIds?.length || value.noteUrls?.length, {
    message: "Provide query, noteIds, or noteUrls",
  }),
  xhs_prepare_comment: noteLocatorSchema.extend({
    content: z.string().trim().min(1).max(500),
    replyToCommentId: z.string().trim().min(1).optional(),
    profileName: profileNameSchema.optional(),
  }),
  xhs_confirm_comment: z.object({
    previewId: z.uuid(),
  }),
  xhs_prepare_like_state: noteLocatorSchema.extend({
    desiredState: z.enum(["liked", "unliked"]),
    profileName: profileNameSchema.optional(),
  }),
  xhs_confirm_like_state: z.object({
    previewId: z.uuid(),
  }),
  xhs_publish_graphic_note: publishInputBaseSchema.extend({
    confirm: z.boolean().default(false),
  }),
  xhs_research_topic: z.object({
    topic: topicSchema,
    sources: z.array(z.enum(["search", "feed"])).min(1).max(2).default(["search", "feed"]),
    limit: positiveLimitSchema,
    profileName: profileNameSchema.optional(),
  }),
  xhs_engage_note: noteLocatorSchema.extend({
    action: z.enum(["comment", "reply", "like", "unlike"]),
    content: z.string().trim().min(1).max(500).optional(),
    replyToCommentId: z.string().trim().min(1).optional(),
    confirm: z.boolean().default(false),
    profileName: profileNameSchema.optional(),
  }).superRefine((value, ctx) => {
    if ((value.action === "comment" || value.action === "reply") && !value.content) {
      ctx.addIssue({
        code: "custom",
        message: "content is required for comment and reply actions",
        path: ["content"],
      });
    }

    if (value.action === "reply" && !value.replyToCommentId) {
      ctx.addIssue({
        code: "custom",
        message: "replyToCommentId is required for reply actions",
        path: ["replyToCommentId"],
      });
    }
  }),
  xhs_fetch_hot_notes: z.object({
    topic: topicSchema.optional(),
    sources: z.array(z.enum(["search", "feed"])).min(1).max(2).default(["search", "feed"]),
    limit: positiveLimitSchema,
    profileName: profileNameSchema.optional(),
  }),
  xhs_learn_topic_notes: z.object({
    topic: topicSchema,
    aspect: z.string().trim().min(1).max(120).optional(),
    sources: z.array(z.enum(["search", "feed"])).min(1).max(2).default(["search", "feed"]),
    limit: positiveLimitSchema.default(12),
    profileName: profileNameSchema.optional(),
  }),
  xhs_plan_note_images: z.object({
    topic: topicSchema,
    draftTitle: z.string().trim().min(1).max(40).optional(),
    draftBody: z.string().trim().min(1).max(2_000).optional(),
    aspect: z.string().trim().min(1).max(120).optional(),
    acquireMode: z.enum(["plan", "acquire"]).default("plan"),
    preferredSource: z.enum(["hybrid", "ai", "gallery"]).default("hybrid"),
    profileName: profileNameSchema.optional(),
  }),
  xhs_publish_topic_note: z.object({
    topic: topicSchema,
    aspect: z.string().trim().min(1).max(120).optional(),
    audience: z.string().trim().min(1).max(120).optional(),
    tone: z.string().trim().min(1).max(120).optional(),
    limit: positiveLimitSchema.default(10),
    confirmImageAcquisition: z.boolean().default(false),
    autoCreatePreview: z.boolean().default(false),
    profileName: profileNameSchema.optional(),
  }),
  xhs_refresh_note_growth: noteLocatorSchema.extend({
    topic: topicSchema.optional(),
    window: z.enum(["immediate", "24h"]).default("immediate"),
    profileName: profileNameSchema.optional(),
  }),
  xhs_handle_intent: z.object({
    requestText: z.string().trim().min(1).max(500),
    profileName: profileNameSchema.optional(),
    autoCreatePreview: z.boolean().default(false),
  }),
} as const;

export type ToolName = keyof typeof toolInputSchemas;

export type ToolInputMap = {
  [K in ToolName]: z.infer<(typeof toolInputSchemas)[K]>;
};

export interface NoteSummary {
  noteId?: string;
  url: string;
  title: string;
  author?: string;
  excerpt?: string;
  tags: string[];
  likeCount?: number;
  commentCount?: number;
  collectCount?: number;
  imageCount?: number;
  source: "search" | "feed" | "detail";
}

export interface NoteDetail extends NoteSummary {
  body?: string;
  images: Array<{ url: string; width?: number; height?: number }>;
  commentsPreview: Array<{
    commentId?: string;
    author?: string;
    content: string;
  }>;
}

export interface InsightSummary {
  sampleCount: number;
  averageTitleLength: number;
  topTitlePrefixes: string[];
  topTags: Array<{ tag: string; count: number }>;
  topPostingHours: Array<{ hour: number; count: number }>;
  imageCountDistribution: Array<{ imageCount: number; count: number }>;
  visualPatterns: string[];
}

export interface TopicPlaybook {
  topic: string;
  aspect?: string;
  sampleCount: number;
  titlePatterns: string[];
  bodyHooks: string[];
  topTags: string[];
  imagePatterns: string[];
  galleryQueries: string[];
  aiPrompts: string[];
  updatedAt: string;
}

export interface ImagePlan {
  topic: string;
  coverDirection: string;
  imageSetPlan: string[];
  galleryQueries: string[];
  aiPrompts: string[];
  selectedImages?: Array<{
    source: "ai" | "gallery";
    url?: string;
    localPath?: string;
    prompt?: string;
    provider: string;
  }>;
}

export interface IntentResolution {
  intent: "publish" | "fetch_hot" | "learn" | "plan_images" | "unknown";
  topic?: string;
  aspect?: string;
  normalizedRequest: string;
}

export function parseToolInput<T extends ToolName>(toolName: T, input: unknown): ToolInputMap[T] {
  return toolInputSchemas[toolName].parse(input) as ToolInputMap[T];
}
