<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.md">English</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/sensor-dramaturg/readme.png" width="400" alt="sensor-dramaturg" />
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@mcptoolshop/sensor-dramaturg"><img src="https://img.shields.io/npm/v/@mcptoolshop/sensor-dramaturg?label=npm&color=cb3837" alt="npm version" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mcp-tool-shop-org/sensor-dramaturg/ci.yml?branch=main&label=CI" alt="CI" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/actions/workflows/codeql.yml"><img src="https://img.shields.io/github/actions/workflow/status/mcp-tool-shop-org/sensor-dramaturg/codeql.yml?branch=main&label=CodeQL" alt="CodeQL" /></a>
  <a href="https://github.com/mcp-tool-shop-org/sensor-dramaturg/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="https://mcp-tool-shop-org.github.io/sensor-dramaturg/"><img src="https://img.shields.io/badge/landing-page-7c3aed" alt="Landing Page" /></a>
</p>

基于证据的编剧工作室辅助工具，MCP 服务器 (`io.github.mcp-tool-shop-org/sensor-dramaturg`)，适用于 **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**，涵盖 **RPG**、**营销**、**电影**和 **剧本** 等领域。

`sensor-dramaturg` 为您的 LLM 提供了一套严谨的戏剧结构工具——12 个五层垂直角色、最佳-最差量化（BWS）对比变体提案、4D 偏好引擎规范漂移检查以及语音音板朗读指令——同时严格保留 Storyboard OS 功能包 C2（易于浏览的卡片）和功能包 C3（人工审核的对比补丁）。

---

## 如何与 Storyboard OS (`v1.8.0+`) 配合使用

1. **检查有界因果锥：** 在 `@storyboard-os/mcp` 上调用 `storyboard_inspect_subgraph`，以切片出令牌效率高的 $k$-hop 窗口，并使用其完整的 `canonicalBoardDigest`。
2. **评论、提案、审核规范或进行朗读：** 将 `subgraph` 传递到 `@mcptoolshop/sensor-dramaturg`（`dramaturg_critique_subgraph`、`dramaturg_pitch_variants`、`dramaturg_canon_check`、`dramaturg_table_read`）。
3. **在浏览器中并排查看：** 将返回的 `patchProposal` 以 1:1 的比例传递到 `storyboard_propose_patch`（`@storyboard-os/mcp`）。Storyboard OS 会生成确定性的 8 像素网格对齐的 DAG 坐标，并在 `PatchReviewDrawer` 中通过 `"Link Folder"` 实时显示排队的 `.storyboard-patch.json`——不会直接修改数据包。

---

## 功能

- **12 个五层垂直角色（`dramaturg-voice/v1.0` — `Psyche`、`Theme`、`Rhetoric`、`Delivery`、`Stance`）：**
- **RPG：** `quest-architect`（分支代理和容错锁定）、`grimdark-lorekeeper`（派系稀缺性和世界成本）、`reactive-psychologist`（同伴记忆和道德冲突）
- **营销：** `skeptical-cmo`（先验证，后宣传；确保宣传内容准确）、`launch-marshal`（向前 DAG 关键路径和所有权控制）、`direct-response-chief`（消除从引人注目的内容到行动号召的障碍）
- **电影：** `previs-producer`（覆盖经济性和制作风险）、`auteur-dp`（视线几何、镜头语法和视觉过渡）、`trailer-cutter`（冷场开场和结尾剪辑）
- **剧本：** `showrunner-doctor`（情节转折、B 故事冲突和结构推进）、`dialogue-punchup`（强化暗示和策略转变）、`table-read-director`（呼吸节奏、双重对话和声音对比）
- **8 个 C3 安全的 MCP 工具，带有 4 个提示 `ToolAnnotations`（`openWorldHint: false`、`destructiveHint: false`）：**
- 每个引用都会与服务器上的 `subgraph.frames` / `subgraph.connections` 进行对比；`dramaturg_pitch_variants` 会按变体（`introduced_in_variant`）顺序跟踪新生成的帧和连接 ID，且不会出现跨变体 ID 泄漏。
- **最佳-最差量化（BWS）对比排名：** 根据操作类型 Jaccard 散度、目标帧散度、拓扑差异和角色立场正交性，对 `2..4` 结构替代方案进行评分。
- **4D 偏好引擎规范漂移评分：** 使用谐波最小维度惩罚（`pass | warn | block`）评估 `doctrineAlignment`、`continuityCoherence`、`voiceDistinctiveness` 和 `thematicPayoff`。
- **语音音板朗读指令：** 输出 `ComedicVoiceDirectiveV2`（相互的 Kokoro `speed` ↔ Piper VITS `length_scale`、`[0.35, 0.78]` VITS 清晰度限制、普通话 `zf_`/`zm_` 零音高偏移音调保护）、`MusicalVoiceDirective` 以及可插入的 `cast` + `dialogueScript`，用于 `@mcptoolshop/voice-soundboard-mcp`。
- **零云端支出本地推理：** 默认情况下，它可以开箱即用（`$0.00`，无网络调用），或者连接到本地循环回退 Ollama 守护程序（`SENSOR_DRAMATURG_PROVIDER=ollama`）；计量 `:cloud` 标签和 `ollama.com` 主机已被强制阻止（`CLOUD_ENDPOINT_FORBIDDEN`）。

---

## 快速入门

### 通过 `npx` 运行（MCP 客户端配置）

```json
{
  "mcpServers": {
    "storyboard": {
      "command": "npx",
      "args": ["-y", "@storyboard-os/mcp", "--workspace", "/path/to/packs", "--allow-write"]
    },
    "dramaturg": {
      "command": "npx",
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

或者生成一个渐进式的 **工具指南针（`v2.6.0+`）** 网关配置，其中包含 `storyboard`、`dramaturg`、`world`、`voice` 和 `humor`：

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### 启用本地循环回退 Ollama（`$0.00` GPU/CPU 推理）

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## MCP 工具参考（8 个工具）

| 工具 | 只读 | 幂等 | 目的 |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | 设置活动垂直方向（`rpg`、`marketing`、`cinematic`、`screenplay`）、角色集合（`1..4`）、`autonomyLevel`（`0..3`）和规范包 |
| `dramaturg_mode_get` | `true` | `true` | 检查活动会话配置、选定的角色和本地推理提供程序状态 |
| `dramaturg_critique_subgraph` | `true` | `true` | 在 `InspectedSubgraph` 上运行多角色诊断注释，并进行服务器端引用验证 |
| `dramaturg_pitch_variants` | `true` | `false` | 提案 `2..4` BWS 排序的对比 `StoryboardPatchProposal` 变体（省略 `position`/`size` 以进行 Storyboard OS DAG 自动布局） |
| `dramaturg_punch_up_inspector` | `true` | `false` | 丰富深度 `content.*` 检查器字段（`update_frame_content`），同时保持 C2 卡片 `title`（`<=80`）和 `summary`（`<=140`）易于浏览 |
| `dramaturg_motif_track` | `true` | `true` | 审核设置 → 回声 → 结果轨迹，以发现未解决的设置和未兑现的结果 |
| `dramaturg_canon_check` | `true` | `true` | 根据教义关键词、禁止的套路和必需的术语，对 4D 偏好引擎规范一致性进行评分 |
| `dramaturg_table_read` | `true` | `true` | 生成语音音板 `ComedicVoiceDirectiveV2`、`MusicalVoiceDirective`、`cast` 和 `dialogueScript` 提示 |

---

## 环境变量

| 变量 | 默认值 | 描述 |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic`（零 I/O 规则合成器）或 `ollama`（具有自动确定性回退功能的本地循环回退守护程序） |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | 本地 Ollama 模型标签（包含 `:cloud` 或 `-cloud` 的标签将被拒绝） |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | 本地 Ollama 端点（限制为 `127.0.0.1`、`localhost`、`[::1]`，除非 `SENSOR_DRAMATURG_ALLOW_LAN=true`） |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | 将 `true` 设置为允许私有 LAN Ollama 主机（`ollama.com` 仍然被禁止） |

---

## 安全与威胁模型

- **涉及的数据：** 仅为内存中的 JSON 工具参数（`InspectedSubgraph`、规范字符串和会话角色设置），通过 `stdio` JSON-RPC（`>= Node.js 22.13.0`）接收。
- **不涉及的数据：** 零次读取或写入磁盘上的 `.storyboard.json` 项目包，零次提取环境秘密，零次访问浏览器/cookie，零次调用外部云端 API。
- **无遥测：** `@mcptoolshop/sensor-dramaturg` 不会发出任何遥测、分析或崩溃报告信标。
- **安全与隔离：** 6 阶段 NFKC/同形字/控制字符文本安全层，服务器端幻觉 ID 剥离，C2 单行长度限制，以及 C3 人工审核的补丁提案。有关完整的保证边界和漏洞报告，请参阅 [`SECURITY.md`](SECURITY.md)。

---

## 开发

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## 许可证

MIT — 由 <a href="https://mcp-tool-shop.github.io/">MCP 工具店</a> 构建。
