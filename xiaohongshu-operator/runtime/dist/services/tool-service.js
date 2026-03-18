import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ToolError } from "../errors.js";
import { resolveIntent } from "./intent-router.js";
import { ImageProviderSuite } from "./image-providers.js";
function nowIso() {
    return new Date().toISOString();
}
function expireAt(hours = 24) {
    return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}
function assertFileExists(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new ToolError("VALIDATION_ERROR", `Local image file does not exist: ${filePath}`);
    }
}
function dedupeByUrl(items) {
    const seen = new Set();
    return items.filter((item) => {
        if (seen.has(item.url)) {
            return false;
        }
        seen.add(item.url);
        return true;
    });
}
function uniqueStrings(values, limit = values.length) {
    const seen = new Set();
    const output = [];
    for (const value of values) {
        const normalized = value?.trim();
        if (!normalized || seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        output.push(normalized);
        if (output.length >= limit) {
            break;
        }
    }
    return output;
}
function prefixOfTitle(title) {
    const normalized = title.replace(/\s+/g, "");
    return normalized.slice(0, Math.min(6, normalized.length));
}
function firstSentence(text) {
    if (!text) {
        return undefined;
    }
    return text
        .split(/[。！？\n]/u)
        .map((item) => item.trim())
        .find(Boolean);
}
function trimToLength(text, maxLength) {
    return text.length <= maxLength ? text : text.slice(0, maxLength);
}
function scoreNote(note) {
    return (note.likeCount ?? 0) * 3 + (note.commentCount ?? 0) * 2 + (note.collectCount ?? 0);
}
function topicKeywords(topic) {
    const normalized = topic.trim();
    const keywords = new Set([normalized]);
    if (!normalized.includes(" ")) {
        for (let index = 0; index < normalized.length - 1; index += 1) {
            keywords.add(normalized.slice(index, index + 2));
        }
    }
    else {
        for (const part of normalized.split(/\s+/)) {
            if (part) {
                keywords.add(part);
            }
        }
    }
    return [...keywords].filter((item) => item.length >= 2);
}
function isTopicRelevant(note, topic) {
    const haystack = `${note.title} ${note.excerpt ?? ""} ${note.tags.join(" ")}`;
    return topicKeywords(topic).some((keyword) => haystack.includes(keyword));
}
function translateVisualPattern(pattern) {
    switch (pattern) {
        case "multi-grid":
            return "6-9 张拼图式信息卡，适合做步骤和清单";
        case "multi-image-story":
            return "3-5 张连续场景图，适合讲过程和前后对比";
        case "single-cover":
            return "单封面强标题图，适合观点型表达";
        default:
            return pattern;
    }
}
function computeInsights(notes) {
    const titlePrefixCounts = new Map();
    const tagCounts = new Map();
    const imageCountMap = new Map();
    const visualPatterns = new Set();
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
        }
        else if (imageCount >= 2) {
            visualPatterns.add("multi-image-story");
        }
        else if (imageCount === 1) {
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
    db;
    client;
    imageProviders;
    constructor(db, client, options = {}) {
        this.db = db;
        this.client = client;
        this.imageProviders = new ImageProviderSuite(options.tempDir ?? process.env.XHS_TEMP_DIR ?? path.join(process.cwd(), ".temp"));
    }
    async execute(toolName, input) {
        switch (toolName) {
            case "xhs_open_auth_session": {
                const payload = input;
                return this.client.openAuthSession(payload.profileName ?? "default", payload.startUrl, payload.keepOpenMs);
            }
            case "xhs_check_auth_status": {
                const payload = input;
                return this.client.checkAuthStatus(payload.profileName ?? "default");
            }
            case "xhs_prepare_publish_note":
                return this.preparePublish(input);
            case "xhs_confirm_publish_note":
                return this.confirmPublish(input.previewId);
            case "xhs_search_notes": {
                const payload = input;
                return this.searchNotes(payload.profileName ?? "default", payload.query, payload.limit, payload.sort);
            }
            case "xhs_fetch_hot_feed": {
                const payload = input;
                return this.fetchHotFeed(payload.profileName ?? "default", payload.limit);
            }
            case "xhs_get_note_detail": {
                const payload = input;
                return this.getNoteDetail(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl });
            }
            case "xhs_analyze_notes":
                return this.analyzeNotes(input);
            case "xhs_prepare_comment":
                return this.prepareComment(input);
            case "xhs_confirm_comment":
                return this.confirmComment(input.previewId);
            case "xhs_prepare_like_state":
                return this.prepareLikeState(input);
            case "xhs_confirm_like_state":
                return this.confirmLikeState(input.previewId);
            case "xhs_publish_graphic_note":
                return this.publishGraphicNote(input);
            case "xhs_research_topic": {
                const payload = input;
                return this.researchTopic(payload.profileName ?? "default", payload.topic, payload.sources, payload.limit);
            }
            case "xhs_engage_note":
                return this.engageNote(input);
            case "xhs_fetch_hot_notes":
                return this.fetchHotNotes(input);
            case "xhs_learn_topic_notes":
                return this.learnTopicNotes(input);
            case "xhs_plan_note_images":
                return this.planNoteImages(input);
            case "xhs_publish_topic_note":
                return this.publishTopicNote(input);
            case "xhs_refresh_note_growth":
                return this.refreshNoteGrowth(input);
            case "xhs_handle_intent":
                return this.handleIntent(input);
            default:
                throw new ToolError("UNSUPPORTED", `Unsupported tool: ${toolName}`);
        }
    }
    preparePublish(input) {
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
    async confirmPublish(previewId) {
        const preview = this.requirePreview(previewId, "publish");
        const payload = JSON.parse(preview.payload);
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
    async searchNotes(profileName, query, limit, sort) {
        const notes = await this.client.searchNotes(profileName, query, limit, sort);
        this.db.upsertNotes(notes, nowIso());
        return { query, notes };
    }
    async fetchHotFeed(profileName, limit) {
        const notes = await this.client.fetchHotFeed(profileName, limit);
        this.db.upsertNotes(notes, nowIso());
        return { notes };
    }
    async getNoteDetail(profileName, locator) {
        const detail = await this.client.getNoteDetail(profileName, locator);
        const updatedAt = nowIso();
        this.db.upsertNotes([detail], updatedAt);
        this.db.replaceNoteImages(detail.url, detail.images, updatedAt);
        this.db.replaceComments(detail.url, detail.commentsPreview, updatedAt);
        return detail;
    }
    async analyzeNotes(input) {
        const profileName = input.profileName ?? "default";
        const collected = [];
        if (input.query) {
            for (const source of input.sourceModes) {
                if (source === "search") {
                    collected.push(...await this.client.searchNotes(profileName, input.query, input.limit, "general"));
                }
                else {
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
    async prepareComment(input) {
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
    async confirmComment(previewId) {
        const preview = this.requirePreview(previewId, "comment");
        const payload = JSON.parse(preview.payload);
        const result = await this.client.commentOnNote(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl }, payload.content, payload.replyToCommentId);
        this.db.markPreviewExecuted(previewId, nowIso());
        return {
            previewId,
            ...result,
        };
    }
    async prepareLikeState(input) {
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
    async confirmLikeState(previewId) {
        const preview = this.requirePreview(previewId, "like_state");
        const payload = JSON.parse(preview.payload);
        const result = await this.client.setLikeState(payload.profileName ?? "default", { noteId: payload.noteId, noteUrl: payload.noteUrl }, payload.desiredState);
        this.db.markPreviewExecuted(previewId, nowIso());
        return {
            previewId,
            ...result,
        };
    }
    async publishGraphicNote(input) {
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
    async researchTopic(profileName, topic, sources, limit) {
        const collected = [];
        if (sources.includes("search")) {
            collected.push(...await this.client.searchNotes(profileName, topic, limit, "general"));
        }
        if (sources.includes("feed")) {
            const feedNotes = await this.client.fetchHotFeed(profileName, limit);
            collected.push(...feedNotes.filter((note) => isTopicRelevant(note, topic)));
        }
        const notes = dedupeByUrl(collected)
            .sort((a, b) => scoreNote(b) - scoreNote(a))
            .slice(0, Math.max(limit, 1));
        this.db.upsertNotes(notes, nowIso());
        return {
            topic,
            notes,
            insights: computeInsights(notes),
        };
    }
    async engageNote(input) {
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
            content: input.content,
            replyToCommentId: input.action === "reply" ? input.replyToCommentId : undefined,
            profileName: input.profileName,
        });
        if (!input.confirm) {
            return { mode: "preview", ...preview };
        }
        return { mode: "confirmed", ...await this.confirmComment(preview.previewId) };
    }
    async fetchHotNotes(input) {
        const profileName = input.profileName ?? "default";
        const collected = [];
        for (const source of input.sources) {
            if (source === "search" && input.topic) {
                collected.push(...await this.client.searchNotes(profileName, input.topic, input.limit, "general"));
            }
            else if (source === "feed") {
                const feedNotes = await this.client.fetchHotFeed(profileName, input.limit);
                collected.push(...(input.topic ? feedNotes.filter((note) => isTopicRelevant(note, input.topic)) : feedNotes));
            }
        }
        const notes = dedupeByUrl(collected)
            .sort((a, b) => scoreNote(b) - scoreNote(a))
            .slice(0, input.limit);
        this.db.upsertNotes(notes, nowIso());
        return {
            topic: input.topic,
            notes,
            sources: input.sources,
        };
    }
    async learnTopicNotes(input) {
        const research = await this.researchTopic(input.profileName ?? "default", input.topic, input.sources, input.limit);
        const playbook = this.buildTopicPlaybook(input.topic, input.aspect, research.notes, research.insights);
        this.db.upsertTopicPlaybook(playbook);
        const imagePlan = this.buildImagePlan({
            topic: input.topic,
            aspect: input.aspect,
            playbook,
        });
        this.db.upsertImagePlaybook({
            topic: input.topic,
            aspect: input.aspect,
            plan: imagePlan,
            updatedAt: nowIso(),
        });
        return {
            topic: input.topic,
            aspect: input.aspect,
            notes: research.notes,
            insights: research.insights,
            playbook,
            imagePlan,
            learningTiming: "每次发帖前先学习，学习结果长期沉淀到知识库",
            growthTiming: ["研究后先记", "发布后立即强化", "24 小时后再次强化"],
        };
    }
    async planNoteImages(input) {
        const storedPlaybook = this.db.getTopicPlaybook(input.topic, input.aspect);
        const storedImagePlan = this.db.getImagePlaybook(input.topic, input.aspect)?.plan;
        const playbook = storedPlaybook ?? this.buildTopicPlaybook(input.topic, input.aspect, [], computeInsights([]));
        const plan = this.buildImagePlan({
            topic: input.topic,
            aspect: input.aspect,
            playbook,
            draftTitle: input.draftTitle,
            draftBody: input.draftBody,
            storedImagePlan,
        });
        if (input.acquireMode === "acquire") {
            plan.selectedImages = await this.imageProviders.acquireImages(plan, input.preferredSource);
        }
        this.db.upsertImagePlaybook({
            topic: input.topic,
            aspect: input.aspect,
            plan,
            updatedAt: nowIso(),
        });
        return {
            topic: input.topic,
            aspect: input.aspect,
            acquireMode: input.acquireMode,
            preferredSource: input.preferredSource,
            providerAvailability: this.imageProviders.getAvailability(),
            plan,
        };
    }
    async publishTopicNote(input) {
        const learning = await this.learnTopicNotes({
            topic: input.topic,
            aspect: input.aspect,
            sources: ["search", "feed"],
            limit: input.limit,
            profileName: input.profileName,
        });
        const draft = this.buildDraftFromPlaybook(learning.playbook, {
            topic: input.topic,
            aspect: input.aspect,
            audience: input.audience,
            tone: input.tone,
        });
        const plannedImages = await this.planNoteImages({
            topic: input.topic,
            aspect: input.aspect,
            draftTitle: draft.title,
            draftBody: draft.body,
            acquireMode: input.confirmImageAcquisition ? "acquire" : "plan",
            preferredSource: "hybrid",
            profileName: input.profileName,
        });
        const result = {
            mode: "strategy",
            topic: input.topic,
            aspect: input.aspect,
            draft,
            learning,
            imagePlan: plannedImages.plan,
            providerAvailability: plannedImages.providerAvailability,
            publishPolicy: {
                learnBeforePublish: true,
                imageAcquisitionRequiresConfirmation: true,
                growthRefreshWindows: ["immediate", "24h"],
            },
        };
        if (!input.autoCreatePreview) {
            return result;
        }
        const selectedImages = plannedImages.plan.selectedImages ?? [];
        if (!selectedImages.length) {
            return {
                ...result,
                warning: "未创建发帖预览，因为当前没有已确认获取的图片。先开启图片获取确认，或自行提供图片后再发布。",
            };
        }
        const imagePaths = uniqueStrings(selectedImages.map((item) => item.localPath));
        const imageUrls = uniqueStrings(selectedImages.map((item) => (!item.localPath ? item.url : undefined)));
        const preview = this.preparePublish({
            title: draft.title,
            body: draft.body,
            imagePaths: imagePaths.length ? imagePaths : undefined,
            imageUrls: imageUrls.length ? imageUrls : undefined,
            tags: draft.tags,
            profileName: input.profileName,
        });
        return {
            ...result,
            mode: "preview",
            preview,
        };
    }
    async refreshNoteGrowth(input) {
        const detail = await this.getNoteDetail(input.profileName ?? "default", {
            noteId: input.noteId,
            noteUrl: input.noteUrl,
        });
        const metrics = {
            likeCount: detail.likeCount ?? 0,
            commentCount: detail.commentCount ?? 0,
            collectCount: detail.collectCount ?? 0,
            imageCount: detail.imageCount ?? detail.images.length,
        };
        this.db.insertGrowthFeedback({
            noteUrl: detail.url,
            noteId: detail.noteId,
            topic: input.topic,
            window: input.window,
            metrics,
            outcome: {
                title: detail.title,
                tags: detail.tags,
            },
            createdAt: nowIso(),
        });
        return {
            noteUrl: detail.url,
            noteId: detail.noteId,
            topic: input.topic,
            window: input.window,
            metrics,
            nextSuggestedWindow: input.window === "immediate" ? "24h" : undefined,
        };
    }
    async handleIntent(input) {
        const resolution = resolveIntent(input.requestText);
        switch (resolution.intent) {
            case "publish":
                if (!resolution.topic) {
                    throw new ToolError("VALIDATION_ERROR", "无法从请求中识别发布主题，请明确说明要发布什么主题的笔记。");
                }
                return {
                    resolution,
                    result: await this.publishTopicNote({
                        topic: resolution.topic,
                        aspect: resolution.aspect,
                        profileName: input.profileName,
                        limit: 10,
                        confirmImageAcquisition: false,
                        autoCreatePreview: input.autoCreatePreview,
                    }),
                };
            case "fetch_hot":
                return {
                    resolution,
                    result: await this.fetchHotNotes({
                        topic: resolution.topic,
                        sources: resolution.topic ? ["search", "feed"] : ["feed"],
                        limit: 10,
                        profileName: input.profileName,
                    }),
                };
            case "learn":
                if (!resolution.topic) {
                    throw new ToolError("VALIDATION_ERROR", "无法从请求中识别学习主题，请明确说明要学习什么主题或方面。");
                }
                return {
                    resolution,
                    result: await this.learnTopicNotes({
                        topic: resolution.topic,
                        aspect: resolution.aspect,
                        sources: ["search", "feed"],
                        limit: 12,
                        profileName: input.profileName,
                    }),
                };
            case "plan_images":
                if (!resolution.topic) {
                    throw new ToolError("VALIDATION_ERROR", "无法从请求中识别配图主题，请明确说明是给什么主题的笔记配图。");
                }
                return {
                    resolution,
                    result: await this.planNoteImages({
                        topic: resolution.topic,
                        aspect: resolution.aspect,
                        acquireMode: "plan",
                        preferredSource: "hybrid",
                        profileName: input.profileName,
                    }),
                };
            case "unknown":
            default:
                return {
                    resolution,
                    suggestions: [
                        "帮我发一条通勤穿搭的笔记",
                        "拉取热门笔记",
                        "学习热门护肤方面的笔记",
                        "帮我做一套露营主题笔记的配图方案",
                    ],
                };
        }
    }
    buildTopicPlaybook(topic, aspect, notes, insights) {
        const titlePatterns = uniqueStrings([
            ...notes.slice(0, 3).map((note) => note.title),
            ...insights.topTitlePrefixes.map((prefix) => `${prefix}${topic}`),
            aspect ? `${topic}${aspect}怎么做` : `${topic}怎么发更容易被点开`,
        ], 5);
        const bodyHooks = uniqueStrings([
            ...notes.map((note) => firstSentence(note.excerpt)),
            aspect ? `这次只拆 ${aspect}，直接给你可复用的方法。` : `把 ${topic} 热门笔记拆开后，能复用的结构其实很稳定。`,
            `先讲结论，再给步骤，最后补适用场景和注意点。`,
        ], 4);
        const topTags = uniqueStrings([
            ...insights.topTags.map((tag) => tag.tag),
            topic,
            aspect,
        ], 8);
        const imagePatterns = uniqueStrings([
            ...insights.visualPatterns.map(translateVisualPattern),
            `${topic} 封面优先做大字标题 + 场景主体`,
        ], 5);
        const galleryQueries = uniqueStrings([
            `${topic} 封面`,
            aspect ? `${topic} ${aspect}` : undefined,
            `${topic} 场景`,
            `${topic} 生活方式`,
        ], 4);
        const aiPrompts = uniqueStrings([
            `为小红书 ${topic} 笔记生成一张竖版封面图，突出真实生活感、留出大字标题区域，主题是 ${aspect ?? topic}。`,
            `为 ${topic} 笔记生成 3:4 竖版配图，风格干净、轻社交平台视觉、适合做封面和步骤图。`,
        ], 3);
        return {
            topic,
            aspect,
            sampleCount: insights.sampleCount,
            titlePatterns,
            bodyHooks,
            topTags,
            imagePatterns,
            galleryQueries,
            aiPrompts,
            updatedAt: nowIso(),
        };
    }
    buildImagePlan(input) {
        const draftFocus = input.draftTitle ?? input.aspect ?? input.topic;
        const baseQueries = input.storedImagePlan?.galleryQueries ?? [];
        const basePrompts = input.storedImagePlan?.aiPrompts ?? [];
        return {
            topic: input.topic,
            coverDirection: `封面优先 3:4 竖版，大字标题聚焦“${trimToLength(draftFocus, 18)}”，主体要有明确生活场景和人物/物件中心。`,
            imageSetPlan: uniqueStrings([
                `封面图：直接表达 ${draftFocus} 的核心结果或反差点。`,
                `步骤图：拆出 2-3 张过程图，适合做方法或清单。`,
                `细节图：补一个局部细节或前后对比，增强可信度。`,
                `收尾图：用一句结论或提醒收住，适合做最后一页。`,
            ], 4),
            galleryQueries: uniqueStrings([
                ...baseQueries,
                ...input.playbook.galleryQueries,
                `${input.topic} 竖版 封面`,
                input.aspect ? `${input.topic} ${input.aspect} 场景` : undefined,
            ], 5),
            aiPrompts: uniqueStrings([
                ...basePrompts,
                ...input.playbook.aiPrompts,
                `生成一张适合小红书封面的 ${input.topic} 主题图片，竖版 3:4，画面清爽、真实、留白足够，可以叠加标题“${trimToLength(draftFocus, 18)}”。`,
                input.draftBody ? `根据这段笔记正文做配图：${trimToLength(input.draftBody, 120)}` : undefined,
            ], 4),
        };
    }
    buildDraftFromPlaybook(playbook, input) {
        const audienceLine = input.audience ? `更适合 ${input.audience}。` : "优先写给会立刻照着执行的人。";
        const toneLine = input.tone ? `整体语气保持 ${input.tone}。` : "语气尽量直接、像朋友给建议。";
        const title = trimToLength(uniqueStrings([
            `${input.topic}${input.aspect ? input.aspect : ""}实操模板`,
            playbook.titlePatterns[0],
        ], 1)[0] ?? `${input.topic}实操模板`, 40);
        const hook = playbook.bodyHooks[0] ?? `把 ${input.topic} 热门内容拆完后，最值得复用的是这套结构。`;
        const steps = [
            `1. 先给结论：${input.aspect ?? input.topic} 最容易出效果的是“结果先行 + 场景补充”。`,
            `2. 再给方法：把标题、首图、正文第一屏统一围绕一个核心利益点。`,
            `3. 最后给提醒：结尾补上适用场景、踩坑点和一个行动建议。`,
        ].join("\n");
        const body = trimToLength(`${hook}\n\n${audienceLine}${toneLine}\n\n${steps}\n\n如果你也在做 ${input.topic}，这套结构可以直接改成你自己的版本。`, 2_000);
        return {
            title,
            body,
            tags: uniqueStrings([
                ...playbook.topTags.slice(0, 6),
                input.topic,
                input.aspect,
            ], 8),
        };
    }
    requirePreview(id, expectedType) {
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
    async resolveImageFiles(localImagePaths, remoteImageUrls) {
        const resolvedLocal = localImagePaths.map((filePath) => path.resolve(filePath));
        for (const filePath of resolvedLocal) {
            assertFileExists(filePath);
        }
        const downloaded = await this.client.downloadRemoteImages(remoteImageUrls);
        return [...resolvedLocal, ...downloaded];
    }
}
