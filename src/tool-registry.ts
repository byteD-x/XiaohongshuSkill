import type { ToolName } from "./contracts.js";

export interface ToolMetadata {
  summary: string;
  category: "auth" | "read" | "write" | "workflow";
  sideEffect: boolean;
  exampleInput: Record<string, unknown>;
}

export const toolRegistry: Record<ToolName, ToolMetadata> = {
  xhs_open_auth_session: {
    summary: "打开带持久化 profile 的浏览器会话，供人工登录小红书。",
    category: "auth",
    sideEffect: false,
    exampleInput: {
      profileName: "default",
      keepOpenMs: 180000,
      startUrl: "https://www.xiaohongshu.com/explore",
    },
  },
  xhs_check_auth_status: {
    summary: "检查本地 profile 当前是否仍然处于登录状态。",
    category: "auth",
    sideEffect: false,
    exampleInput: {
      profileName: "default",
    },
  },
  xhs_prepare_publish_note: {
    summary: "校验图文笔记发布参数，生成一次性 previewId。",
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
    summary: "执行已预览的发帖动作。",
    category: "write",
    sideEffect: true,
    exampleInput: {
      previewId: "00000000-0000-0000-0000-000000000000",
    },
  },
  xhs_search_notes: {
    summary: "按关键词搜索笔记，并返回热门结果摘要。",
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
    summary: "抓取当前热门 feed 可见的笔记摘要。",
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
    summary: "校验评论或回复目标，并生成 previewId。",
    category: "write",
    sideEffect: false,
    exampleInput: {
      profileName: "default",
      noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
      content: "这套配色很干净，收藏了。",
    },
  },
  xhs_confirm_comment: {
    summary: "执行已预览的评论或回复动作。",
    category: "write",
    sideEffect: true,
    exampleInput: {
      previewId: "00000000-0000-0000-0000-000000000000",
    },
  },
  xhs_prepare_like_state: {
    summary: "预览点赞或取消点赞动作。",
    category: "write",
    sideEffect: false,
    exampleInput: {
      profileName: "default",
      noteUrl: "https://www.xiaohongshu.com/explore/67f0example",
      desiredState: "liked",
    },
  },
  xhs_confirm_like_state: {
    summary: "执行已预览的点赞状态切换。",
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
    summary: "对指定主题同时跑搜索和 feed 抓取并输出洞察。",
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
};
