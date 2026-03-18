export const CREATE_PAGE_URLS = [
    "https://creator.xiaohongshu.com/publish/publish",
    "https://creator.xiaohongshu.com/publish/publish?source=web",
    "https://creator.xiaohongshu.com/",
];
export const SELECTORS = {
    titleInput: [
        'textarea[placeholder*="标题"]',
        'input[placeholder*="标题"]',
        'textarea[aria-label*="标题"]',
    ],
    bodyInput: [
        'textarea[placeholder*="正文"]',
        'div[contenteditable="true"][data-placeholder*="正文"]',
        'div[contenteditable="true"][placeholder*="正文"]',
        'div[contenteditable="true"]',
    ],
    imageFileInput: [
        'input[type="file"][accept*="image"]',
        'input[type="file"]',
    ],
    publishButton: [
        'button:has-text("发布")',
        'button:has-text("立即发布")',
        'button:has-text("发表")',
    ],
    commentInput: [
        'textarea[placeholder*="说点"]',
        'textarea[placeholder*="评论"]',
        'div[contenteditable="true"][data-placeholder*="评论"]',
        'div[contenteditable="true"][placeholder*="评论"]',
    ],
    commentSendButton: [
        'button:has-text("发送")',
        'button:has-text("发布")',
        'button:has-text("评论")',
    ],
    likeButton: [
        'button[aria-label*="赞"]',
        'button:has-text("赞")',
        '[role="button"][aria-label*="赞"]',
    ],
};
