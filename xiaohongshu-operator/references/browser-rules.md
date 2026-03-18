# Browser Rules

## Profile And Login

- Always reuse a persistent browser profile directory.
- Complete login manually through `xhs_open_auth_session`.
- Do not automate account-password login, SMS login, slider solving, or CAPTCHA bypass.
- Treat any login expiration as a recoverable operator action, not a silent retry loop.

## Safety Boundary

- Use read-only tools first when the agent is exploring.
- Use preview-confirm for every side-effect action.
- Treat a consumed or expired `previewId` as invalid.
- Stop immediately when the page shows risk control, login interception, or unexpected confirmation dialogs.

## Selector Drift

- Centralize selector adjustments in [`src/automation/selectors.ts`](E:/Project/XiaohongshuSkill/src/automation/selectors.ts).
- Treat missing title/body/upload/comment/like locators as `DOM_CHANGED`.
- Do not hardcode selectors in multiple files.
- Verify fixes with a reproducible command and, when possible, a real browser profile.

## Remote Images

- Accept only `http` and `https`.
- Reject non-image MIME types.
- Reject files larger than 15 MB.
- Store temporary downloads under the configured temp directory and allow safe cleanup.
