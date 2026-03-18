---
name: xiaohongshu-operator
description: Operate Xiaohongshu note publishing, hot-note research, note-detail reading, learning workflows, image planning, growth feedback, and engagement actions through a local browser-based skill. Use when the user wants to publish a topic note, fetch hot notes, learn popular note patterns for a topic or angle, plan note images, or run preview-confirmed Xiaohongshu actions with a locally logged-in browser profile.
---

# Xiaohongshu Operator

Use this skill to drive the packaged local Xiaohongshu runtime.

Prefer the high-level workflows for normal usage:

- `xhs_handle_intent`
- `xhs_publish_topic_note`
- `xhs_fetch_hot_notes`
- `xhs_learn_topic_notes`
- `xhs_plan_note_images`
- `xhs_refresh_note_growth`

Keep the atomic tools for explicit control over preview, confirmation, or note targeting.

## Install

Prefer the packaged installer:

- `npx xhs-skill install codex`
- `npx xhs-skill install openclaw`
- `npx xhs-skill install generic`

When working inside this repository, `node ./bin/xhs-skill.mjs install <target>` is the local equivalent.

## Calling Pattern

1. Run `xhs_open_auth_session` once and finish login manually in the persistent browser profile.
2. Prefer `xhs_handle_intent` for user-facing natural requests.
3. For publishing, prefer `xhs_publish_topic_note`; it always learns first, stores playbooks, plans images, and only creates a preview when image acquisition has been confirmed.
4. For side-effect actions, keep `previewId` single-use and time-bound.
5. When DOM drift happens, inspect [`references/browser-rules.md`](./references/browser-rules.md) and adjust [`src/automation/selectors.ts`](../src/automation/selectors.ts).

## Built-In Strategy

- Learn before every publish.
- Store learning results in local SQLite playbooks.
- Plan images first, then acquire AI or gallery images only after explicit confirmation.
- Refresh growth twice: immediate and 24h.

## Resources

- `scripts/run-tool.mjs`: Run one tool from the packaged runtime.
- `scripts/start-http.mjs`: Start the packaged HTTP wrapper.
- `references/tool-contracts.md`: Public tool contract summary.
- `references/browser-rules.md`: Login, profile reuse, selector drift, and side-effect safety.
