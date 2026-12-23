[English](README.md) | 简体中文

# 记忆法庭 · Memory Court

**数来源，不数人头。**

两个朋友和一个 AI 都这么说，这是三个来源，还是一个？把你听到的贴进来，一句话或整段群聊都行，记忆法庭会把每个人都连回源头。它在你的浏览器里运行，不用密钥，你贴的内容也不会上传。

<img src="docs/images/home.png" alt="主页（英文界面）。输入框里摆着一段例子聊天，里面说话的 Ana、Bo 和一个 AI 坐在框后面。红线从 AI 连到 Bo，再连到红色的 Ana：听到 3 次，1 个来源。下面六张卡片，是这个网站能做的六件事。">

## 试一试

在线演示 — [aaaa255.github.io/memory-court](https://aaaa255.github.io/memory-court/)

本地需要 Node.js 22 或以上版本（已用 24 测试）和 Git。

```sh
git clone https://github.com/aaaa255/memory-court.git
cd memory-court
node scripts/serve.mjs
```

打开[本地页面](http://127.0.0.1:8080/)。**无需 `npm install`、API 密钥或构建步骤。**
只有可选的[书记员](#问书记员)需要密钥，用的是你自己的。

## 可以做什么

- **数你自己的来源**。主页的输入框里先摆着一段例子，点一下就能贴你自己的：一句话或整段聊天都行。它会标出谁在说、谁听谁说的、一共几个来源。它靠规则来读，不靠 AI，中英文都行，也认得从微信、WhatsApp、Telegram、Slack 和 Discord 复制出来的聊天格式。规则难免读漏，点**细看**就到[数来源](https://aaaa255.github.io/memory-court/#/count)页，可以改它读错的地方，也可以自己从头列。谁没说清楚从哪知道的，页面就提示你去问谁，数字前也会写“最多”。有人说的不一样，比如日子不同，就单独再数一份。这个框只数来源，你要是打了个问题，它会带你去问书记员。
- **查两个 AI 网站**：两个网站给了你同样的答案，会不会是同一个来源？在 [AI 地图](https://aaaa255.github.io/memory-court/#/web)上选出它们，连线就告诉你：一个能不能去问另一个，或者两个是不是都能去问同一家。范围是挑战[智能体网站目录](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md)里的所有网站，依据是它们公开的网络文件；文件只说明能问谁，不说明实际问过谁。

<img src="docs/images/web.png" alt="AI 地图（英文界面），标题是「两个 AI，一个来源？」。一支红箭头从机器人 Spare Hours 指向红色的 Deadline Desk，表示前者会去问后者，盖章「1 个来源」。背景里每个小机器人代表目录里的一个网站，能互相去问的之间有连线：260 个里有 123 个能去问别的网站。">

- **回放案例**，一件一件看证物。四种 AI 记忆策略，也就是四位法官，在四个虚构案例里判定同一组证物：软件发版、集市传言、论文撤稿，以及三个智能体网站一路转述的截止时间。判决旁边的头像就是它依据的说法，指向它，图上会亮出这些人。
- **做假设实验**，撤回、删除或改变证物的依据，找出分岔点。
- **查看上诉、比较法官**，在检查点对照作者写的理想判决；[法官](https://aaaa255.github.io/memory-court/#/judges)页汇总全部案例和变体的成绩。

<img src="docs/images/replay.png" alt="发版案的第 7 步（英文界面）。CI 记录被划掉，转述它的三个人变灰。数人头法官仍然数这三个人，判发布；溯源法官判暂缓。">

## 问书记员

点顶栏的**问书记员**，打开在你浏览器里运行的 AI 助手。你可以让它：

- 数一数你粘贴的消息或描述的说法背后有几个独立来源，并说明每位法官会怎么判。在主页和「数来源」页，它还会把结果画进计数器，你可以改，也可以撤销；
- 讲解案例、证物或某位法官的规则；
- 把案例打开到任意一件证物，并排放任意两位法官；
- 做一次假设实验，再撤销；
- 查两个智能体网站是否可能共用来源，并画出它们的关系；
- 问另外两个智能体网站某个比赛何时截止，再数它们的回答背后有几个来源（见[合作网站](#合作网站)）。

它不能核实一个说法在现实中是否属实，不能上网搜索，也不能改动案例库。新案例和新法官仍然通过 pull request 加入。

书记员用的是你自己的 AI 服务密钥，例如 Otari、OpenRouter、Google AI Studio、Groq、OpenAI 或 Anthropic，也可以用你自己电脑上的模型，例如 Ollama 或 LM Studio 里的。打开面板就会先让你填，之后可以在 **⚙ AI model settings** 里更改；面板上没有按钮的服务商，在 **Advanced settings** 里填它的地址，页面能连接的地址写在 [`index.html`](index.html) 的安全策略里。用自己电脑上的模型时，要先让它接受本站的请求：Ollama 设置 `OLLAMA_ORIGINS`，LM Studio 打开 **Enable CORS**；浏览器询问时选允许。你的消息，以及书记员从页面上读到的内容（比如你在「数来源」页列出的人），会发给你选的服务商。密钥只保存在这个浏览器里、只给本站用。要删除它，先在设置里删掉保存的配置，再关闭标签页。

### 让你自己的智能体来问

其他智能体网站可以通过网络地址 `https://aaaa255.github.io/memory-court/memory_court` 调用书记员：把它加进你的智能体 HOCON 文件的 tools。[给智能体用](https://aaaa255.github.io/memory-court/#/agents)这一页会演示它们能问什么、会得到什么回答。它们只能做三种读取，不能改动任何页面：

| 读取 | 回答什么 |
| --- | --- |
| `weigh_evidence` | 这组说法背后有几个独立来源？ |
| `check_shared_source` | 这两个智能体网站能否转述彼此或同一个第三方网站的回答？ |
| `read_case` | 这个案例里有什么，每位法官错在哪里？ |

想看回放，它们的访客要打开本站。

### 合作网站

书记员可以询问另外两个智能体网站，每次都要你先在同意卡片上点同意：

| 网站 | 网络地址 | 书记员问什么 |
| --- | --- | --- |
| [Deadline Desk](https://deadline-desk-agent.pages.dev/) | `https://deadline-desk-agent.pages.dev/deadline_desk` | 某个比赛何时截止，答案来自它的比赛榜 |
| [Spare Hours](https://spare-hours-agent.pages.dev/) | `https://spare-hours-agent.pages.dev/spare_hours` | 同一个问题；Spare Hours 自己会去问 Deadline Desk |

先问 Deadline Desk 某个比赛何时截止，再让书记员问 Spare Hours 同一个问题并数来源：两个网站给出同一个日期，但 Spare Hours 的日期来自 Deadline Desk，所以法庭只数出一个独立来源。请分两条消息问。运行时每条消息只允许书记员问同一个网站一次，Spare Hours 自己对 Deadline Desk 的调用也算在内。

联系任何网站之前，卡片会显示网站名称、主机名和书记员请求的前 140 个字符。点 **Always allow** 后，直到重新加载页面前，这个主机都不再弹出卡片。请求只是一句简短的问题：书记员被要求绝不放入姓名、邮箱、电话号码或预订码，但运行时不会过滤，所以请在卡片上看一眼。之后合作网站的网络在这个浏览器里用你的密钥运行。它读取自己网站的数据，方式是它的 bridge 分享给本站的读取，或者对 Deadline Desk 来说是它自己的 MCP 服务器，不会再弹第二张卡片。一次调用的花费会超过卡片上的 token 估算，因为估算只算请求本身。

书记员遵循 [Worldwide Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) 规范。它的网络有两个智能体：`court_clerk` 和你对话、操作页面，遇到你描述的几条说法，就交给唯一负责数来源的 `source_counter`。它们的指令在 [memory_court.hocon](memory_court.hocon)，工具是 [site-actions.js](site-actions.js) 里的页面动作，它们怎样接到引擎见[架构说明](docs/architecture.md#the-court-clerk)。改了 HOCON 文件或 [agent-manifest.json](agent-manifest.json) 之后，在那个仓库的克隆里用 agentify-website 技能重新生成网络文件：

```sh
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs memory_court.hocon --manifest agent-manifest.json
```

要按规范检查网站，在同一个克隆里运行一致性检查。它可以检查已发布的网站，也可以检查用 `node scripts/serve.mjs` 启动的本地副本。页面检查需要 Chrome 或 Chromium。

```sh
node <agentic-web>/conformance/check_site.mjs https://aaaa255.github.io/memory-court/
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## 为什么做记忆法庭

| <img src="docs/images/why-echo.svg" width="220" alt="两个人和一个机器人，都用红线连到同一个人。"> | <img src="docs/images/why-self-report.svg" width="220" alt="机器人说自己的活干完了，箭头从这句话指回它自己。"> | <img src="docs/images/why-retraction.svg" width="220" alt="一份被划掉的记录。转述它的两个人变灰，撤回它的那份记录连回它。"> |
| :-- | :-- | :-- |
| **回声**：多个人可能在转述同一个来源，造成多方印证的错觉。 | **自述**：贡献者说「我跑过测试」提供的是关于自己工作的说法。 | **撤回**：记录作废后，依赖它的判决需要重新考虑。 |

在[错误图鉴](docs/failure-zoo.md)里可以查到各类错误和对应的回放入口。

## 用 15 分钟开始贡献

| 从这里开始 | 时间 | 代码 |
| --- | --- | --- |
| 报告一个看不懂的判决 | 5 分钟 | 无 |
| [写一个小案例](docs/write-a-case.md) | 15–60 分钟 | 只用 JSON |
| 复核或翻译案例 | 20–30 分钟 | 无 |
| [添加法官](docs/add-a-judge.md) | 1–2 小时 | 少量 JavaScript |

第一次提交 PR 前，先读[贡献指南](CONTRIBUTING.md)。

## 命令

| 任务 | 直接运行 | npm 脚本 |
| --- | --- | --- |
| 测试 | `node --test` | `npm test` |
| 校验案例 | `node scripts/validate.mjs [--cases-dir <目录>]` | `npm run validate` |
| 打印排行榜 | `node scripts/rank.mjs [--cases-dir <目录>]` | `npm run rank` |
| 本地预览 | `node scripts/serve.mjs [--port <端口>]` | `npm run serve` |
| 刷新 AI 地图 | `node scripts/map-agent-web.mjs [--directory <文件或网址>] [--out <文件>] [--places]` | `npm run map` |

`--cases-dir` 指向另一个带 `index.json` 的文件夹，默认是 `cases/`。端口默认 8080。每个脚本加 `--help` 都会列出它的选项。

## 项目结构

`cases/` 存案例，`src/engine/` 算判决，`src/ui/` 渲染界面，`scripts/` 提供命令，`data/` 存 AI 地图上的网站和连线，`docs/` 和 `test/` 放文档与测试。书记员由根目录的 `site.js`、`site-actions.js`、`memory_court.hocon` 和 `agent-manifest.json`，以及 `src/agent/`、`bridge/` 和 `runtime/` 组成。详见[架构说明](docs/architecture.md)。

## 路线图

你来当法官、浏览器内编辑案例、亮出一件证物撑着的所有说法、离线 LLM 法官及结果标注，以及真实智能体记忆框架的适配器。

## 社区

请阅读[行为准则](CODE_OF_CONDUCT.md)和[安全报告政策](SECURITY.md)。

联系方式 — [GitHub Discussions](https://github.com/aaaa255/memory-court/discussions)。维护者：[@aaaa255](https://github.com/aaaa255)。

贡献者名单维护在[英文 README](README.md#contributors)。

## 许可证

[MIT](LICENSE)。`runtime/` 里的助手运行时原样来自 [agentic-web](https://github.com/cognizant-ai-labs/agentic-web)，采用 [Apache License 2.0](runtime/LICENSE.txt)。
