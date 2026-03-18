# Xiaohongshu Skill

这是一个给 `Codex / OpenClaw / 其他 agent / AI` 调用的小红书运营自动化 skill。

它能做两类事：

- 读和学：抓取热门笔记、按主题抓热门、看笔记详情、学习热门标题/正文/标签/配图套路、回收增长数据。
- 发和互动：图文发帖、评论、回复、点赞、取消点赞。所有有副作用的动作默认都走 `preview -> confirm`。

这版已经把以下策略固化进工作流：

- 发帖前每次都先学习一次热门内容。
- 学习结果会长期沉淀到本地知识库。
- 配图默认先出方案，再按确认决定是否调 AI 出图或图库选图。
- 成长反馈分两次记录：发布后立即一次，24 小时再一次。

## 能做什么

- `xhs_publish_topic_note`
  给一个主题，先学习，再生成标题、正文、标签和配图方案，按需创建发帖预览。
- `xhs_fetch_hot_notes`
  拉取全站热门，或者拉取某个主题的热门笔记。
- `xhs_learn_topic_notes`
  学习某个主题或某个方面的热门内容，把打法写进长期知识库。
- `xhs_plan_note_images`
  输出“配什么图、几张图、封面怎么做、用什么图库检索词、AI prompt 写什么”。
- `xhs_refresh_note_growth`
  回收一篇笔记的即时或 24 小时互动数据。
- `xhs_handle_intent`
  直接接中文自然请求，比如“帮我发一条通勤穿搭的笔记”。

底层原子工具也都还在，适合显式控制登录、预览、确认和单条详情抓取。

## 最简安装

### 给 Codex

对外安装命令形态是：

```bash
npx xhs-skill install codex
```

如果你当前就在这个仓库里开发或本地调试，用：

```bash
node .\bin\xhs-skill.mjs install codex
```

安装后会把 skill 放到 `~/.codex/skills/xiaohongshu-operator`。重开 Codex 会话后，直接使用 `$xiaohongshu-operator`。

### 给 OpenClaw

对外安装命令形态是：

```bash
npx xhs-skill install openclaw
```

仓库内调试用：

```bash
node .\bin\xhs-skill.mjs install openclaw
```

默认安装到 `~/.openclaw/skills/xiaohongshu-operator`。如果你设置了 `OPENCLAW_HOME`，会改装到 `$OPENCLAW_HOME/skills/xiaohongshu-operator`。

### 给其他 AI / agent

如果对方不是 Codex，也不是 OpenClaw，直接装通用包：

```bash
npx xhs-skill install generic
```

仓库内调试用：

```bash
node .\bin\xhs-skill.mjs install generic
```

默认安装到当前仓库的 `.installed/xiaohongshu-operator`。其他 agent 同理：

- 支持 skill 包或本地插件目录：直接接 `xiaohongshu-operator/`
- 支持本地 HTTP 工具：启动 `scripts/start-http.mjs`
- 支持外部 CLI：调用 `runtime/dist/cli.js`

## 怎么接到 Agent / Skill 里

不是把整个仓库源码贴进 prompt，也不是把整份 README 复制到对话里。

### Codex 示例

1. 安装：

```bash
npx xhs-skill install codex
```

2. 重开 Codex 会话。

3. 直接说中文自然请求，或者显式调用 skill：

```text
帮我发一条通勤穿搭的笔记
```

```text
学习热门护肤方面的笔记
```

```text
拉取热门笔记
```

```text
Use $xiaohongshu-operator to plan images for a camping Xiaohongshu note.
```

### OpenClaw 和其他 AI 同理

- 如果它支持本地 skill / plugin 目录，就接安装后的 `xiaohongshu-operator/`。
- 如果它更喜欢 HTTP 工具，就跑本地 HTTP 服务。
- 如果它只支持命令行工具，就让它调用 `runtime/dist/cli.js`。
- 如果它能理解自然语言工具描述，就优先让它走 `xhs_handle_intent`，这样用户可以直接用中文触发。

## 用户可以怎么触发

安装好之后，用户可以直接用中文说：

- `帮我发一条通勤穿搭的笔记`
- `帮我发一条露营主题的小红书`
- `拉取热门笔记`
- `抓取露营热门笔记`
- `学习热门护肤方面的笔记`
- `学习热门配图方面的笔记`
- `帮我做一套露营主题笔记的配图方案`
- `回收这篇笔记 24 小时的增长数据`

这些自然请求会路由到高层工作流，不需要用户先记原子工具名。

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

### 3. 打开一次登录会话

```bash
npm run tool -- run --tool xhs_open_auth_session --input-file .\examples\open-auth-session.json
```

### 4. 直接走中文自然触发

```bash
npm run tool -- run --tool xhs_handle_intent --input-file .\examples\intent-publish-topic.json
```

### 5. 或者走高层工作流

```bash
npm run tool -- run --tool xhs_publish_topic_note --input-file .\examples\publish-topic-note.json
```

```bash
npm run tool -- run --tool xhs_learn_topic_notes --input-file .\examples\learn-topic-notes.json
```

## HTTP 接入

启动本地 HTTP 服务：

```bash
npm run tool -- serve --host 127.0.0.1 --port 8787
```

主要接口：

- `GET /health`
- `GET /doctor`
- `GET /tools`
- `GET /tools/:toolName`
- `GET /templates/:toolName`
- `POST /run`

`POST /run` 例子：

```json
{
  "tool": "xhs_handle_intent",
  "input": {
    "requestText": "帮我发一条通勤穿搭的笔记",
    "autoCreatePreview": false
  }
}
```

## CLI 常用命令

列出全部工具：

```bash
npm run tool -- list
```

查看某个工具说明：

```bash
npm run tool -- describe --tool xhs_publish_topic_note
```

输出某个工具的示例 JSON：

```bash
npm run tool -- template --tool xhs_handle_intent
```

运行某个工具：

```bash
npm run tool -- run --tool xhs_handle_intent --input "{\"requestText\":\"拉取热门笔记\"}"
```

如果命令行转义麻烦，优先用 `--input-file`。

## 配图与增长相关环境变量

如果只想出方案，不需要额外配置。

如果希望自动出图或自动选图库图片，可以配置：

- `OPENAI_API_KEY`
- `OPENAI_IMAGE_MODEL`
- `OPENAI_IMAGE_API_URL`
- `OPENAI_IMAGE_SIZE`
- `PEXELS_API_KEY`

未配置这些变量时：

- `xhs_plan_note_images` 仍会输出配图方案
- 但不会真的去调 AI 出图或图库搜索
- `xhs_publish_topic_note` 也不会自动拿图创建预览，除非你自己提供图片

## 数据目录

默认会创建：

- `.data/`：SQLite、profile、长期知识库
- `.temp/`：远程图片和 AI 图的临时文件
- `.installed/`：通用安装目标

SQLite 里会保存：

- 登录 profile 记录
- 所有 preview 记录
- 笔记摘要、指标快照、图片、评论
- 主题打法知识库 `topic_playbooks`
- 配图打法知识库 `image_playbooks`
- 成长反馈 `growth_feedback`
- 工具调用审计日志 `action_runs`

## 示例文件

仓库内置了可直接修改的输入样例：

- `examples/open-auth-session.json`
- `examples/publish-preview.json`
- `examples/research-topic.json`
- `examples/engage-like-preview.json`
- `examples/engage-comment-preview.json`
- `examples/intent-publish-topic.json`
- `examples/publish-topic-note.json`
- `examples/learn-topic-notes.json`

## 验证

类型检查：

```bash
npm run check
```

测试：

```bash
npm test
```

打包 skill runtime：

```bash
npm run package:skill
```

校验 skill 结构：

```bash
npm run validate:skill
```

## 当前限制

- 当前只支持图文笔记，不支持视频笔记和定时发布。
- 登录方式固定为人工先登录，再复用本地浏览器 profile。
- 发帖、评论、回复、点赞依赖页面选择器；如果小红书前端改版，需要更新 `src/automation/selectors.ts`。
- 不提供验证码处理、批量群控、多账号池或任何规避平台风控的能力。
