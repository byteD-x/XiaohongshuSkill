# Tool Contracts

## Common Rules

- All tools return JSON.
- All side-effect actions default to preview-confirm flow.
- All tools accept `profileName`; default value is `default`.
- All failures are returned as structured errors with `code`, `message`, and optional `details`.

## Atomic Tools

### xhs_open_auth_session

- Input: `profileName?`, `keepOpenMs`, `startUrl`
- Output: `profileName`, `profileDir`, `startUrl`, `keepOpenMs`
- Failure: `UNSUPPORTED` when no browser executable is available

### xhs_check_auth_status

- Input: `profileName?`
- Output: `profileName`, `loggedIn`, `cookieCount`, `currentUrl`
- Failure: `AUTH_REQUIRED` or browser startup failures when the profile cannot be opened

### xhs_prepare_publish_note

- Input: `title`, `body`, `imagePaths[]?`, `imageUrls[]?`, `tags[]?`, `profileName?`
- Output: `previewId`, `expiresAt`, `normalizedImages`
- Failure: `VALIDATION_ERROR` when local files are missing or no image is provided

### xhs_confirm_publish_note

- Input: `previewId`
- Output: `previewId`, `published`, `url`, `noteId?`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`, `NETWORK_ERROR`

### xhs_search_notes

- Input: `query`, `sort`, `limit`, `profileName?`
- Output: `query`, `notes[]`
- Failure: `DOM_CHANGED` when the result cards cannot be parsed

### xhs_fetch_hot_feed

- Input: `limit`, `profileName?`
- Output: `notes[]`
- Failure: `DOM_CHANGED` when the feed cannot be parsed

### xhs_get_note_detail

- Input: `noteId` or `noteUrl`, `profileName?`
- Output: note detail with images and comment preview
- Failure: `NOT_FOUND`, `DOM_CHANGED`

### xhs_analyze_notes

- Input: `query?`, `noteIds[]?`, `noteUrls[]?`, `sourceModes[]`, `limit`, `profileName?`
- Output: `notes[]`, `insights`
- Failure: upstream read failures from search/feed/detail tools

### xhs_prepare_comment

- Input: `noteId` or `noteUrl`, `content`, `replyToCommentId?`, `profileName?`
- Output: `previewId`, `expiresAt`, `targetUrl`, `replyToCommentId?`
- Failure: `NOT_FOUND`, `VALIDATION_ERROR`

### xhs_confirm_comment

- Input: `previewId`
- Output: `previewId`, `commented`, `url`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`, `NOT_FOUND`

### xhs_prepare_like_state

- Input: `noteId` or `noteUrl`, `desiredState`, `profileName?`
- Output: `previewId`, `expiresAt`, `targetUrl`, `desiredState`
- Failure: `NOT_FOUND`, `VALIDATION_ERROR`

### xhs_confirm_like_state

- Input: `previewId`
- Output: `previewId`, `applied`, `url`, `desiredState`
- Failure: `ACTION_BLOCKED`, `DOM_CHANGED`

## Workflow Tools

### xhs_publish_graphic_note

- Input: same as `xhs_prepare_publish_note` plus `confirm`
- Output: preview mode or confirmed publish result
- Failure: same as prepare/confirm publish path

### xhs_research_topic

- Input: `topic`, `sources[]`, `limit`, `profileName?`
- Output: `topic`, `notes[]`, `insights`
- Failure: same as search/feed tools

### xhs_engage_note

- Input: `action`, `noteId` or `noteUrl`, `content?`, `replyToCommentId?`, `confirm`, `profileName?`
- Output: preview mode or confirmed comment/reply/like result
- Failure: same as comment/like tools
