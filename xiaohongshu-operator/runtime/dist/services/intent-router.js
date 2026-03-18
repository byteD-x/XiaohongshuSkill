function cleanRequest(requestText) {
    return requestText.replace(/\s+/g, " ").trim();
}
function trimTopic(value) {
    return value?.replace(/^(关于|有关|一条|一个|一些)/, "").replace(/(的)?(笔记|帖子|贴子|内容)$/u, "").trim() || undefined;
}
function inferAspect(text) {
    const aspectMatch = text.match(/(?:学习|研究|拆解)(.+?)(?:方面|方向|套路|方法)/u);
    if (aspectMatch?.[1]) {
        return trimTopic(aspectMatch[1]);
    }
    const explicitMatch = text.match(/(?:在|从)(.+?)(?:方面|方向)/u);
    return trimTopic(explicitMatch?.[1]);
}
export function resolveIntent(requestText) {
    const normalizedRequest = cleanRequest(requestText);
    const publishMatch = normalizedRequest.match(/(?:帮我|请)?(?:发|写|做|生成)(?:一条|一个)?(?:(.+?))(?:的)?(?:小红书|笔记|帖子|贴子)/u);
    if (publishMatch?.[1]) {
        return {
            intent: "publish",
            topic: trimTopic(publishMatch[1]),
            normalizedRequest,
        };
    }
    const fetchMatch = normalizedRequest.match(/(?:拉取|抓取|搜索|找出)(?:(.+?))?(?:热门|爆款)(?:笔记|帖子|贴子|内容)?/u);
    if (fetchMatch) {
        return {
            intent: "fetch_hot",
            topic: trimTopic(fetchMatch[1]),
            normalizedRequest,
        };
    }
    if (/^(?:学习|研究|拆解)/u.test(normalizedRequest)) {
        const learnBody = normalizedRequest.replace(/^(?:学习|研究|拆解)/u, "").trim();
        const topicCandidate = learnBody
            .replace(/^(?:热门|爆款)/u, "")
            .replace(/(?:方面|方向).*/u, "")
            .replace(/(?:的)?(?:笔记|帖子|贴子|内容|套路|方法|方式)$/u, "")
            .trim();
        return {
            intent: "learn",
            topic: trimTopic(topicCandidate),
            aspect: inferAspect(normalizedRequest),
            normalizedRequest,
        };
    }
    if (/(?:配图|配什么图|出图|封面图|图库)/u.test(normalizedRequest)) {
        const topicMatch = normalizedRequest.match(/(?:给|为|帮我)?(?:(.+?))(?:做配图|配图|出图)/u);
        return {
            intent: "plan_images",
            topic: trimTopic(topicMatch?.[1]),
            normalizedRequest,
        };
    }
    return {
        intent: "unknown",
        normalizedRequest,
    };
}
