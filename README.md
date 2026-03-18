# Xiaohongshu Skill Project

这是一个给 `agent / AI / OpenClaw / Codex` 一类宿主调用的小红书自动化 Skill 项目。

它提供的是一套本地可控、可审计、可扩展的工具层，而不是把能力写死在 prompt 里。当前已经支持：

- 发布图文笔记
- 抓取热门笔记
- 抓取指定主题的热门内容
- 学习热门标题、正文结构、标签和配图模式
- 搜索热门笔记
- 获取笔记详情
- 评论、回复、点赞、取消点赞
- 对所有有副作用的动作执行 `preview -> confirm` 安全流程

## 有什么用

这个项目主要服务三类场景：

1. 内容生产
   先让 agent 生成标题、正文和配图方案，再调用本工具落到小红书。
2. 内容研究
   抓取热门笔记、搜索指定主题、汇总结构化洞察，给上层 agent 做选题和文案学习。
3. 运营互动
   在人工确认前提下，执行评论、回复、点赞、取消点赞，并保留本地审计记录。

## 当前能力

读操作：

- `xhs_check_auth_status`
- `xhs_search_notes`
- `xhs_fetch_hot_feed`
- `xhs_get_note_detail`
- `xhs_analyze_notes`
- `xhs_research_topic`

写操作：

- `xhs_prepare_publish_note`
- `xhs_confirm_publish_note`
- `xhs_prepare_comment`
- `xhs_confirm_comment`
- `xhs_prepare_like_state`
- `xhs_confirm_like_state`

工作流操作：

- `xhs_publish_graphic_note`
- `xhs_engage_note`

环境与辅助：

- `xhs_open_auth_session`
- `doctor`
- `describe`
- `template`
- `serve`

## 技术方案

- 运行时：`Node.js 22+`
- 自动化：`playwright-core`
- 本地数据：`SQLite`
- 输入校验：`zod`
- 本地 HTTP 包装：Node 内置 `http`
- 测试：`Vitest + 浏览器夹具测试`

项目默认复用人工已经登录的浏览器 profile，不自动处理账号密码、验证码或风控绕过。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 检查运行环境

```bash
npm run tool -- doctor
```

如果没有自动识别浏览器，设置以下任一环境变量：

- `XHS_BROWSER_PATH`
- `XHS_BROWSER_CHANNEL=chrome`
- `XHS_BROWSER_CHANNEL=msedge`

常用可选环境变量：

- `XHS_DATA_DIR`
- `XHS_DB_PATH`
- `XHS_TEMP_DIR`
- `XHS_PROFILES_DIR`
- `XHS_HEADLESS`
- `XHS_ACTION_TIMEOUT_MS`
- `XHS_SKILL_PROJECT_ROOT`

### 3. 打开登录会话

推荐先用示例文件，避免 PowerShell 里 JSON 引号转义问题：

```bash
node --import tsx .\src\cli.ts run --tool xhs_open_auth_session --input-file .\examples\open-auth-session.json
```

浏览器打开后，手动登录一次小红书，登录态会保存在本地 profile 目录。

### 4. 检查登录态

```bash
node --import tsx .\src\cli.ts run --tool xhs_check_auth_status --input "{\"profileName\":\"default\"}"
```

### 5. 开始使用读操作

搜索热门笔记：

```bash
node --import tsx .\src\cli.ts run --tool xhs_search_notes --input "{\"profileName\":\"default\",\"query\":\"春季穿搭\",\"limit\":5}"
```

研究一个主题：

```bash
node --import tsx .\src\cli.ts run --tool xhs_research_topic --input-file .\examples\research-topic.json
```

### 6. 使用写操作时先预览再确认

先预览发帖：

```bash
node --import tsx .\src\cli.ts run --tool xhs_publish_graphic_note --input-file .\examples\publish-preview.json
```

返回结果里会包含 `previewId`。如果要真正执行，再调用确认工具：

```bash
node --import tsx .\src\cli.ts run --tool xhs_confirm_publish_note --input "{\"previewId\":\"<your-preview-id>\"}"
```

点赞预览：

```bash
node --import tsx .\src\cli.ts run --tool xhs_engage_note --input-file .\examples\engage-like-preview.json
```

评论预览：

```bash
node --import tsx .\src\cli.ts run --tool xhs_engage_note --input-file .\examples\engage-comment-preview.json
```

## 如何接入 Agent / Skill

结论先说：

- 不是把整份 `README.md` 直接粘贴进 prompt。
- 也不是把整个仓库源码直接复制到 agent 的对话里。
- 对于支持 Skill 机制的 agent，应该接入 `xiaohongshu-operator/` 这个 skill 文件夹。
- 对于不支持 Skill 机制、只支持工具调用的 agent，应该把本项目的 CLI 或 HTTP 服务暴露成外部工具。

下面以 `Codex` 为例，其他 AI / agent 平台同理。

### 方式一：接成 Codex Skill

这是最推荐的方式。

你要接入的不是 README，而是这个目录：

- `xiaohongshu-operator/`

推荐步骤：

1. 保留整个项目仓库在本机，比如：
   `E:\Project\XiaohongshuSkill`
2. 把 `xiaohongshu-operator` 目录复制到 Codex 的 skills 目录，例如：
   `%USERPROFILE%\.codex\skills\xiaohongshu-operator`
3. 设置环境变量：
   `XHS_SKILL_PROJECT_ROOT=E:\Project\XiaohongshuSkill`
4. 安装依赖：

```bash
cd E:\Project\XiaohongshuSkill
npm install
```

5. 在 Codex 里直接调用 skill，例如：

```text
Use $xiaohongshu-operator to research hot Xiaohongshu posts about spring outfits.
```

或者：

```text
Use $xiaohongshu-operator to prepare a Xiaohongshu image-note publish preview with my local images.
```

为什么要设置 `XHS_SKILL_PROJECT_ROOT`：

- `xiaohongshu-operator/` 本身只是 skill 描述和桥接脚本。
- 真正执行能力的是当前仓库里的 `src/cli.ts`、`node_modules/`、SQLite 和 Playwright 运行环境。
- 如果你只复制了 skill 文件夹，桥接脚本要通过 `XHS_SKILL_PROJECT_ROOT` 找到项目根目录。

### 方式二：不接 Skill，只把 CLI 接成 Agent 工具

如果某个 agent 平台没有原生 Skill 机制，就不要粘贴 `SKILL.md`，而是直接把 CLI 命令注册成外部工具。

核心命令：

```bash
node --import tsx E:\Project\XiaohongshuSkill\src\cli.ts run --tool <tool-name> --input-file <json-file>
```

或者在项目根目录里：

```bash
npm run tool -- run --tool <tool-name> --input-file .\examples\some-example.json
```

### 方式三：把本地 HTTP 服务接成 Agent 工具

如果 agent 平台更适合接 HTTP，而不是命令行，那么直接启动本地服务：

```bash
npm run tool -- serve --host 127.0.0.1 --port 8787
```

启动后可用接口：

- `GET /health`
- `GET /doctor`
- `GET /tools`
- `GET /tools/:toolName`
- `GET /templates/:toolName`
- `POST /run`

示例：

```bash
curl http://127.0.0.1:8787/tools
```

```bash
curl -X POST http://127.0.0.1:8787/run ^
  -H "Content-Type: application/json" ^
  -d "{\"tool\":\"xhs_publish_graphic_note\",\"input\":{\"profileName\":\"default\",\"title\":\"春日穿搭模板\",\"body\":\"示例正文\",\"imagePaths\":[\"C:/path/to/look-1.jpg\"],\"confirm\":false}}"
```

对于 OpenClaw、其他桌面 agent、工作流 agent 或自建 agent 平台，这种 HTTP 接法通常最直接。

### 方式四：只把 Skill 内容粘到系统提示里

不推荐，但可以作为临时方案。

如果某个平台既没有 Skill 目录机制，也不方便注册命令行或 HTTP 工具，那么可以把下面两类内容摘出来放进系统提示：

- `xiaohongshu-operator/SKILL.md`
- `xiaohongshu-operator/references/tool-contracts.md`

但要注意：

- 这种方式只能让模型“知道怎么调用”。
- 不能自动获得本地执行能力。
- 真正执行发帖、抓取、评论、点赞，仍然要靠外部工具或命令。

## CLI 命令

列出全部工具：

```bash
npm run tool -- list
```

查看单个工具说明：

```bash
npm run tool -- describe --tool xhs_publish_graphic_note
```

输出单个工具的示例 JSON：

```bash
npm run tool -- template --tool xhs_research_topic
```

运行一个工具：

```bash
npm run tool -- run --tool <tool-name> --input '<json>'
```

或：

```bash
npm run tool -- run --tool <tool-name> --input-file .\examples\some-example.json
```

启动本地 HTTP 包装：

```bash
npm run tool -- serve --host 127.0.0.1 --port 8787
```

## 示例文件

仓库内置了几份可直接改的示例输入：

- `examples/open-auth-session.json`
- `examples/publish-preview.json`
- `examples/research-topic.json`
- `examples/engage-like-preview.json`
- `examples/engage-comment-preview.json`

## 数据与目录

默认会在项目目录下创建：

- `.data/`：SQLite 数据库和 profile 数据
- `.temp/`：远程图片下载临时文件

数据库里会保存：

- profile 记录
- preview 记录
- 笔记摘要和指标快照
- 图片与评论快照
- 每次工具调用的 action run 审计日志

## 验证

类型检查：

```bash
npm run check
```

运行测试：

```bash
npm test
```

校验 Skill 结构：

```bash
npm run validate:skill
```

## 已实现的稳健性增强

- 页面解析已拆为独立纯函数模块，便于集中修复 DOM 漂移。
- 已提供本地 HTTP 包装，不需要所有宿主都直接调用 CLI。
- 已增加无副作用的浏览器夹具测试，用静态 HTML 验证解析逻辑。

## 重要限制

- 当前只支持图文笔记，不支持视频笔记和定时发布。
- 发帖、评论、回复、点赞依赖页面选择器；如果小红书前端改版，需要调整 `src/automation/selectors.ts`。
- 登录方式固定为人工先登录，再复用本地 profile。
- 不提供验证码处理、批量群控、多账号池或任何规避平台风控的能力。

## 仓库结构

- `src/`：核心实现
- `tests/`：单元测试和浏览器夹具测试
- `examples/`：示例输入 JSON
- `xiaohongshu-operator/`：Skill 包装、引用文档和桥接脚本
