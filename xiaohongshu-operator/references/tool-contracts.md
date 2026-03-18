# Tool Contracts

## Common Rules

- All tools return JSON.
- All side-effect actions default to preview-confirm flow.
- `profileName` defaults to `default`.
- Failures are returned as structured errors with `code`, `message`, and optional `details`.

## High-Level Workflows

### `xhs_handle_intent`

- Input: `requestText`, `profileName?`, `autoCreatePreview?`
- Output: `resolution` plus routed workflow result
- Use for: Chinese natural requests such as “帮我发一条某主题的笔记”, “拉取热门笔记”, “学习热门某方面的笔记”
- Failure: `VALIDATION_ERROR` when the topic cannot be inferred for a publish/learn/image request

### `xhs_publish_topic_note`

- Input: `topic`, `aspect?`, `audience?`, `tone?`, `limit`, `confirmImageAcquisition`, `autoCreatePreview`, `profileName?`
- Output: strategy package including `draft`, `learning`, `imagePlan`; optionally `preview`
- Behavior: always learns first; only acquires images when `confirmImageAcquisition=true`
- Failure: upstream read failures, image provider failures, or publish preview validation failures

### `xhs_fetch_hot_notes`

- Input: `topic?`, `sources[]`, `limit`, `profileName?`
- Output: `topic?`, `sources[]`, `notes[]`
- Failure: same as search/feed read tools

### `xhs_learn_topic_notes`

- Input: `topic`, `aspect?`, `sources[]`, `limit`, `profileName?`
- Output: `notes[]`, `insights`, `playbook`, `imagePlan`
- Behavior: writes topic and image playbooks into SQLite
- Failure: same as research/read tools

### `xhs_plan_note_images`

- Input: `topic`, `draftTitle?`, `draftBody?`, `aspect?`, `acquireMode`, `preferredSource`, `profileName?`
- Output: `plan`, `providerAvailability`, optional `selectedImages`
- Behavior:
  - `acquireMode=plan`: only output strategy
  - `acquireMode=acquire`: call providers if keys are configured
- Failure: `NETWORK_ERROR` when provider calls fail

### `xhs_refresh_note_growth`

- Input: `noteId` or `noteUrl`, `topic?`, `window`, `profileName?`
- Output: `metrics`, `window`, `nextSuggestedWindow?`
- Behavior: stores one growth feedback record per execution
- Failure: same as note detail fetching

## Atomic Publish / Engage Tools

### `xhs_prepare_publish_note`

- Input: `title`, `body`, `imagePaths[]?`, `imageUrls[]?`, `tags[]?`, `profileName?`
- Output: `previewId`, `expiresAt`, `normalizedImages`
- Failure: `VALIDATION_ERROR` when no image is provided or a local image path does not exist

### `xhs_confirm_publish_note`

- Input: `previewId`
- Output: `previewId`, `published`, `url`, `noteId?`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`, `NETWORK_ERROR`

### `xhs_prepare_comment`

- Input: `noteId` or `noteUrl`, `content`, `replyToCommentId?`, `profileName?`
- Output: `previewId`, `expiresAt`, `targetUrl`, `replyToCommentId?`
- Failure: `NOT_FOUND`, `VALIDATION_ERROR`

### `xhs_confirm_comment`

- Input: `previewId`
- Output: `previewId`, `commented`, `url`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`, `NOT_FOUND`

### `xhs_prepare_like_state`

- Input: `noteId` or `noteUrl`, `desiredState`, `profileName?`
- Output: `previewId`, `expiresAt`, `targetUrl`, `desiredState`
- Failure: `NOT_FOUND`, `VALIDATION_ERROR`

### `xhs_confirm_like_state`

- Input: `previewId`
- Output: `previewId`, `applied`, `url`, `desiredState`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`

## Read / Research Tools

### `xhs_open_auth_session`

- Input: `profileName?`, `keepOpenMs`, `startUrl`
- Output: `profileName`, `profileDir`, `startUrl`, `keepOpenMs`

### `xhs_check_auth_status`

- Input: `profileName?`
- Output: `profileName`, `loggedIn`, `cookieCount`, `currentUrl`

### `xhs_search_notes`

- Input: `query`, `sort`, `limit`, `profileName?`
- Output: `query`, `notes[]`

### `xhs_fetch_hot_feed`

- Input: `limit`, `profileName?`
- Output: `notes[]`

### `xhs_get_note_detail`

- Input: `noteId` or `noteUrl`, `profileName?`
- Output: note detail with images and comment preview

### `xhs_analyze_notes`

- Input: `query?`, `noteIds[]?`, `noteUrls[]?`, `sourceModes[]`, `limit`, `profileName?`
- Output: `notes[]`, `insights`

### `xhs_publish_graphic_note`

- Input: publish input plus `confirm`
- Output: preview mode or confirmed publish result

### `xhs_research_topic`

- Input: `topic`, `sources[]`, `limit`, `profileName?`
- Output: `topic`, `notes[]`, `insights`

### `xhs_engage_note`

- Input: `action`, `noteId` or `noteUrl`, `content?`, `replyToCommentId?`, `confirm`, `profileName?`
- Output: preview mode or confirmed comment/reply/like result
