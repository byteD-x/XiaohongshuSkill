---
name: xiaohongshu-operator
description: Publish Xiaohongshu image notes, inspect auth state, search hot notes, fetch note details, analyze topic patterns, and manage comments or likes through a local automation tool. Use when Codex needs to help an agent or operator work on Xiaohongshu note publishing, content research, image-note study, engagement operations, or preview-confirmed side-effect actions with a locally logged-in browser profile.
---

# Xiaohongshu Operator

## Overview

Use this skill to operate a local Xiaohongshu automation runtime that exposes both atomic tools and higher-level workflows.
Prefer the workflow tools for common agent tasks, and fall back to atomic tools when the caller needs explicit control over preview, confirmation, or note targeting.

## Quick Start

1. Ensure the local project dependencies are installed and the browser path is available.
2. Run `xhs_open_auth_session` once to complete manual login in a persistent browser profile.
3. Use read-only tools first: `xhs_check_auth_status`, `xhs_search_notes`, `xhs_fetch_hot_feed`, `xhs_get_note_detail`, `xhs_analyze_notes`, `xhs_research_topic`.
4. Use side-effect tools only through preview-confirm order:
   `xhs_prepare_publish_note -> xhs_confirm_publish_note`
   `xhs_prepare_comment -> xhs_confirm_comment`
   `xhs_prepare_like_state -> xhs_confirm_like_state`
5. Use workflow tools only when the caller wants the skill to choose the preview-confirm path automatically.

## Tool Groups

### Read And Research

- `xhs_check_auth_status`: Verify whether a persisted profile is still logged in.
- `xhs_search_notes`: Search Xiaohongshu notes by keyword and return ranked note summaries.
- `xhs_fetch_hot_feed`: Capture visible hot notes from the feed page.
- `xhs_get_note_detail`: Fetch a note detail page, including images and comment preview.
- `xhs_analyze_notes`: Produce structured insights from search results or explicit note IDs/URLs.
- `xhs_research_topic`: Run a topic workflow across search and feed sources, then aggregate insights.

### Publish And Engage

- `xhs_prepare_publish_note`: Validate publish payload, persist a preview token, and report image normalization counts.
- `xhs_confirm_publish_note`: Execute the previously previewed publish action.
- `xhs_prepare_comment`: Validate a note target and persist a preview token for comment or reply.
- `xhs_confirm_comment`: Execute a prepared comment or reply.
- `xhs_prepare_like_state`: Validate a note target and persist a preview token for like or unlike.
- `xhs_confirm_like_state`: Execute a prepared like-state change.
- `xhs_publish_graphic_note`: Workflow wrapper around publish preview-confirm.
- `xhs_engage_note`: Workflow wrapper around comment/reply/like preview-confirm.

## Calling Pattern

- Prefer `npm run tool -- describe --tool <tool-name>` before first use.
- Prefer `npm run tool -- template --tool <tool-name>` or the JSON files in `../examples/` when generating payloads.
- Prefer `npm run tool -- run --tool <tool-name> --input '<json>'`.
- Prefer `--input-file` when the shell makes JSON quoting unreliable.
- If this skill folder is copied outside the repository, set `XHS_SKILL_PROJECT_ROOT` so `scripts/run-tool.mjs` can locate the project root.
- Prefer `profileName="default"` unless the caller intentionally manages multiple local profiles.
- Treat `previewId` as single-use and time-bound. Do not reuse it after execution or expiry.
- Treat DOM or selector failures as site drift. Do not guess success; inspect [`references/browser-rules.md`](./references/browser-rules.md) and [`src/automation/selectors.ts`](../src/automation/selectors.ts).

## Resources

- `scripts/run-tool.mjs`: Wrapper that forwards a tool call into the local TypeScript CLI.
- `references/tool-contracts.md`: Input, output, and failure-mode summary for every public tool.
- `references/browser-rules.md`: Browser profile, login, selector drift, and side-effect safety rules.
