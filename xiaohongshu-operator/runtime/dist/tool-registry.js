export const toolRegistry = {
    xhs_open_auth_session: {
        summary: "打开持久化浏览器 profile，给人工完成一次小红书登录。",
        category: "auth",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            keepOpenMs: 180000,
            startUrl: "https://www.xiaohongshu.com/explore",
        },
    },
    xhs_check_auth_status: {
        summary: "检查本地 profile 当前是否仍处于登录态。",
        category: "auth",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
        },
    },
    xhs_prepare_publish_note: {
        summary: "校验图文发帖参数并生成一次性 previewId，不直接发帖。",
        category: "write",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            title: "春日通勤穿搭模板",
            body: "今天分享一套适合上班也适合周末出门的轻通勤穿搭。",
            imagePaths: [
                "C:/path/to/look-1.jpg",
            ],
            tags: ["春季穿搭", "通勤穿搭"],
        },
    },
    xhs_confirm_publish_note: {
        summary: "执行已经预览过的发帖动作。",
        category: "write",
        sideEffect: true,
        exampleInput: {
            previewId: "00000000-0000-0000-0000-000000000000",
        },
    },
    xhs_search_notes: {
        summary: "按关键词搜索笔记并返回排序后的热门结果摘要。",
        category: "read",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            query: "春季穿搭",
            limit: 10,
            sort: "general",
        },
    },
    xhs_fetch_hot_feed: {
        summary: "抓取当前发现流或首页可见的热门笔记。",
        category: "read",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            limit: 10,
        },
    },
    xhs_get_note_detail: {
        summary: "获取单篇笔记详情，包括图片和评论预览。",
        category: "read",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
        },
    },
    xhs_analyze_notes: {
        summary: "对搜索结果或指定笔记做结构化洞察分析。",
        category: "read",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            query: "早春穿搭",
            sourceModes: ["search", "feed"],
            limit: 8,
        },
    },
    xhs_prepare_comment: {
        summary: "校验评论或回复目标并生成 previewId。",
        category: "write",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
            content: "这套配色很干净，收藏了。",
        },
    },
    xhs_confirm_comment: {
        summary: "执行已经预览过的评论或回复动作。",
        category: "write",
        sideEffect: true,
        exampleInput: {
            previewId: "00000000-0000-0000-0000-000000000000",
        },
    },
    xhs_prepare_like_state: {
        summary: "预览点赞或取消点赞，不直接执行。",
        category: "write",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
            desiredState: "liked",
        },
    },
    xhs_confirm_like_state: {
        summary: "执行已经预览过的点赞状态切换。",
        category: "write",
        sideEffect: true,
        exampleInput: {
            previewId: "00000000-0000-0000-0000-000000000000",
        },
    },
    xhs_publish_graphic_note: {
        summary: "图文发帖工作流。confirm=false 时仅生成预览，confirm=true 时直接执行。",
        category: "workflow",
        sideEffect: true,
        exampleInput: {
            profileName: "default",
            title: "春日穿搭模板",
            body: "示例正文",
            imagePaths: [
                "C:/path/to/look-1.jpg",
            ],
            confirm: false,
        },
    },
    xhs_research_topic: {
        summary: "围绕一个主题同时跑搜索和热门流，输出样本和结构化洞察。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            topic: "通勤穿搭",
            sources: ["search", "feed"],
            limit: 10,
        },
    },
    xhs_engage_note: {
        summary: "评论、回复、点赞、取消点赞的一体化工作流。",
        category: "workflow",
        sideEffect: true,
        exampleInput: {
            profileName: "default",
            noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
            action: "like",
            confirm: false,
        },
    },
    xhs_fetch_hot_notes: {
        summary: "抓取全站热门或指定主题的热门笔记，优先给上层 agent 做素材池。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            topic: "露营",
            sources: ["search", "feed"],
            limit: 10,
        },
    },
    xhs_learn_topic_notes: {
        summary: "学习某个主题或某个方面的热门笔记，并把标题、结构、标签和配图打法写入长期知识库。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            topic: "护肤",
            aspect: "配图",
            sources: ["search", "feed"],
            limit: 12,
        },
    },
    xhs_plan_note_images: {
        summary: "先出配图方案；在显式确认时再调用 AI 出图或图库选图。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            topic: "露营",
            draftTitle: "露营新手怎么拍更容易出片",
            acquireMode: "plan",
            preferredSource: "hybrid",
        },
    },
    xhs_publish_topic_note: {
        summary: "高层发帖工作流：每次先学习，再生成标题正文和配图策略，最后按需创建发布预览。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            topic: "通勤穿搭",
            aspect: "春季",
            audience: "25-32 岁女生",
            tone: "直接、实用",
            limit: 10,
            confirmImageAcquisition: false,
            autoCreatePreview: false,
        },
    },
    xhs_refresh_note_growth: {
        summary: "回收一篇笔记的即时或 24 小时互动数据，给成长反馈闭环使用。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
            topic: "通勤穿搭",
            window: "immediate",
        },
    },
    xhs_handle_intent: {
        summary: "直接接中文自然请求，例如发主题笔记、拉取热门、学习某方面热门笔记、做配图方案。",
        category: "workflow",
        sideEffect: false,
        exampleInput: {
            profileName: "default",
            requestText: "帮我发一条通勤穿搭的笔记",
            autoCreatePreview: false,
        },
    },
};
