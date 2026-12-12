[English](README.md) | 简体中文

# 记忆法庭 · Memory Court

**数来源，不数人头。**

记忆法庭回放不同策略是怎样判定同一组证物的。改动一条证物，就能看到判决在哪一步分岔。内置案例包括软件发版、集市传言和论文撤稿，故事均为虚构。

<img src="docs/images/replay.png" alt="发版案的第 7 步。CI 记录被撤回，依赖它的说法变淡。数人头法官仍判发布，溯源法官判暂缓。">

## 试一试

在线演示 — [aaaa255.github.io/memory-court](https://aaaa255.github.io/memory-court/)

本地需要 Node.js 22 或以上版本（已用 24 测试）和 Git。

```sh
git clone https://github.com/aaaa255/memory-court.git
cd memory-court
node scripts/serve.mjs
```

打开[本地页面](http://127.0.0.1:8080/)。**无需 `npm install`、API 密钥或构建步骤。**

## 可以做什么

- **回放**每件证物。指向一个判决，图上会亮出它依据的说法。
- **做假设实验**，撤回、删除或改变证物的依据，找出分岔点。
- **查看上诉和排行榜**，在检查点对照作者写的理想判决，并比较不同策略。

## 为什么做记忆法庭

| <img src="docs/images/why-echo.svg" width="220" alt="三个空心点都连回同一个实心点。"> | <img src="docs/images/why-self-report.svg" width="220" alt="一个实心点，箭头绕一圈指回它自己。"> | <img src="docs/images/why-retraction.svg" width="220" alt="一个被划掉的方形来源。引用它的两条说法变淡，一个红点从下方连回它。"> |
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

## 给 ECWoC 2027 贡献者

1. 挑一个带 `good first issue` 或 `no-code` 标签、还没人认领的任务。
   任务列表：[good first issue](https://github.com/aaaa255/memory-court/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)、[no-code](https://github.com/aaaa255/memory-court/issues?q=is%3Aissue+is%3Aopen+label%3Ano-code)。
2. 在任务下留言认领，然后照[贡献指南](CONTRIBUTING.md#claim-an-issue)一路做到提交 PR。

## 命令

| 任务 | 直接运行 | npm 脚本 |
| --- | --- | --- |
| 测试 | `node --test` | `npm test` |
| 校验案例 | `node scripts/validate.mjs [--cases-dir <目录>]` | `npm run validate` |
| 打印排行榜 | `node scripts/rank.mjs [--cases-dir <目录>]` | `npm run rank` |
| 本地预览 | `node scripts/serve.mjs [--port <端口>]` | `npm run serve` |

`--cases-dir` 指向另一个带 `index.json` 的文件夹，默认是 `cases/`。端口默认 8080。每个脚本加 `--help` 都会列出它的选项。

## 项目结构

`cases/` 存案例，`src/engine/` 算判决，`src/ui/` 渲染界面，`scripts/` 提供命令，`docs/` 和 `test/` 放文档与测试。详见[架构说明](docs/architecture.md)。

## 路线图

你来当法官、浏览器内编辑案例、亮出一件证物撑着的所有说法、离线 LLM 法官及结果标注，以及真实智能体记忆框架的适配器。

## 社区

请阅读[行为准则](CODE_OF_CONDUCT.md)和[安全报告政策](SECURITY.md)。

联系方式 — [GitHub Discussions](https://github.com/aaaa255/memory-court/discussions)。维护者：[@aaaa255](https://github.com/aaaa255)。

贡献者名单维护在[英文 README](README.md#contributors)。

## 许可证

[MIT](LICENSE)
