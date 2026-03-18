const COUNT_REGEX = /(\d+(?:\.\d+)?)(万|千|k|K|w|W)?/;
export function parseChineseCount(rawText) {
    if (!rawText) {
        return undefined;
    }
    const normalized = rawText.trim().replace(/,/g, "");
    if (!normalized) {
        return undefined;
    }
    const match = normalized.match(COUNT_REGEX);
    if (!match) {
        return undefined;
    }
    const numeric = Number(match[1]);
    if (Number.isNaN(numeric)) {
        return undefined;
    }
    switch (match[2]) {
        case "万":
        case "w":
        case "W":
            return Math.round(numeric * 10_000);
        case "千":
        case "k":
        case "K":
            return Math.round(numeric * 1_000);
        default:
            return Math.round(numeric);
    }
}
export function normalizeNoteId(url) {
    const match = url.match(/\/(?:explore|discovery\/item)\/([^/?#]+)/);
    return match?.[1];
}
export function extractTags(text) {
    return Array.from(new Set((text.match(/#([^\s#]+)/g) ?? []).map((tag) => tag.slice(1))));
}
function normalizeText(text) {
    return (text ?? "").replace(/\s+/g, " ").trim();
}
function pickTitle(candidate) {
    const cleanedTitle = normalizeText(candidate.title);
    if (cleanedTitle) {
        return cleanedTitle;
    }
    const cleanedAlt = normalizeText(candidate.imageAlt);
    if (cleanedAlt) {
        return cleanedAlt;
    }
    const excerpt = normalizeText(candidate.excerpt);
    if (excerpt) {
        return excerpt.split(" ").find((part) => part.length >= 4) ?? excerpt.slice(0, 40);
    }
    return "Untitled note";
}
function pickExcerpt(candidate) {
    const excerpt = normalizeText(candidate.excerpt);
    return excerpt ? excerpt.slice(0, 180) : undefined;
}
function metricValue(metricsText, patterns) {
    for (const pattern of patterns) {
        const match = metricsText.match(pattern);
        const parsed = parseChineseCount(match?.[1]);
        if (parsed !== undefined) {
            return parsed;
        }
    }
    return undefined;
}
export function parseNoteCards(candidates, source) {
    const seen = new Set();
    const parsed = [];
    for (const candidate of candidates) {
        if (!candidate.url || seen.has(candidate.url)) {
            continue;
        }
        const metricsText = normalizeText(candidate.metricsText);
        parsed.push({
            noteId: normalizeNoteId(candidate.url),
            url: candidate.url,
            title: pickTitle(candidate),
            author: normalizeText(candidate.author) || undefined,
            excerpt: pickExcerpt(candidate),
            tags: candidate.tags,
            likeCount: metricValue(metricsText, [
                /(?:赞|点赞)\s*([0-9.,万千kKwW]+)/,
                /([0-9.,万千kKwW]+)\s*(?:赞|点赞)/,
            ]),
            commentCount: metricValue(metricsText, [
                /(?:评论)\s*([0-9.,万千kKwW]+)/,
                /([0-9.,万千kKwW]+)\s*(?:评论)/,
            ]),
            collectCount: metricValue(metricsText, [
                /(?:收藏)\s*([0-9.,万千kKwW]+)/,
                /([0-9.,万千kKwW]+)\s*(?:收藏)/,
            ]),
            imageCount: candidate.imageCount,
            source,
        });
        seen.add(candidate.url);
    }
    return parsed;
}
export function parseNoteDetail(snapshot) {
    const description = normalizeText(snapshot.description);
    const visibleText = normalizeText(snapshot.visibleText);
    const images = snapshot.images
        .filter((image) => image.url && !image.url.startsWith("data:"))
        .slice(0, 12);
    const commentsPreview = snapshot.commentsPreview
        .map((comment) => ({
        commentId: comment.commentId,
        author: normalizeText(comment.author) || undefined,
        content: normalizeText(comment.content).slice(0, 180),
    }))
        .filter((comment) => comment.content.length >= 3)
        .slice(0, 10);
    const body = description || visibleText.slice(0, 500);
    return {
        noteId: normalizeNoteId(snapshot.url),
        url: snapshot.url,
        title: normalizeText(snapshot.title) || "Untitled note",
        author: normalizeText(snapshot.author) || undefined,
        body: body || undefined,
        excerpt: visibleText.slice(0, 180) || undefined,
        tags: extractTags(description || visibleText),
        images,
        commentsPreview,
        source: "detail",
        imageCount: images.length,
    };
}
