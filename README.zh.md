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

基于证据的编剧协作工具 MCP 服务器 (`io.github.mcp-tool-shop-org/sensor-dramaturg`)，适用于 **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**，涵盖 **RPG**、**营销**、**电影**和 **剧本** 等领域。

`sensor-dramaturg` 为您的 LLM 提供了一套严谨的戏剧结构——**12 个五层垂直角色**、**主动最佳-最差量化 (BWS)** 对比变体提案，并结合 **预 BWS 口味引擎规范的严格限制**、**4 个提供商的推理路由器**（`deterministic`、本地回环 `ollama`、Google Gemini 4 `neon` 交互 + 决策 + `gemini-embedding-2`，以及 Google Colab `colab`）、**`node:sqlite` + 768 维 RRF 跨领域戏剧结构枢纽**，以及 **18/18 零冲突语音音板 + OpenTimelineIO 剧本朗读**——同时严格保留 Storyboard OS 功能通道 C2（易于浏览的卡片）和功能通道 C3（人工审核的对比补丁审查）。

---

## 如何与 Storyboard OS (`v1.8.0+`) 配合使用

1. **检查有界因果锥：** 在 `@storyboard-os/mcp` 上调用 `storyboard_inspect_subgraph`，以切片出令牌效率高的 $k$-跳窗口，并包含其完整的 `canonicalBoardDigest`。
2. **评论、提案、查询枢纽、审核规范或进行剧本朗读：** 将 `subgraph` 传递到 `@mcptoolshop/sensor-dramaturg`（`dramaturg_critique_subgraph`、`dramaturg_pitch_variants`、`dramaturg_canon_check`、`dramaturg_table_read`、`dramaturg_nexus_ingest`、`dramaturg_nexus_query`）。
3. **在浏览器中并排查看：** 将返回的 `patchProposal`（或剧本朗读 `pacingPatchProposal`）以 1:1 的比例输入到 `storyboard_propose_patch`（`@storyboard-os/mcp`）。Storyboard OS 会生成确定性的 8 像素对齐的 DAG 坐标，并通过 `"Link Folder"` 在 `PatchReviewDrawer` 中实时显示排队的 `.storyboard-patch.json`——不会对原始数据包进行直接修改。

---

## 功能

- **12个五层垂直角色（`dramaturg-voice/v1.0` — `Psyche`、`Theme`、`Rhetoric`、`Delivery`、`Stance`）：**
- **RPG：** `quest-architect`（`bm_lewis`）、`grimdark-lorekeeper`（`bm_fable`）、`reactive-psychologist`（`af_sarah`）
- **营销：** `skeptical-cmo`（`bf_alice`）、`launch-marshal`（`am_eric`）、`direct-response-chief`（`am_puck`）
- **电影：** `previs-producer`（`af_jessica`）、`auteur-dp`（`af_aoede`）、`trailer-cutter`（`am_onyx`）
- **剧本：** `showrunner-doctor`（`bf_isabella`）、`dialogue-punchup`（`af_sky`）、`table-read-director`（`am_liam`）
- **四提供商架构（`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` 计算单元）：**
- **零劫持默认设置：** 默认情况下，系统会以确定性的方式运行（`openWorldHint: false`、`0` 套接字）。环境中的 `GEMINI_API_KEY` / `GOOGLE_API_KEY` 变量绝不会劫持本地执行，除非明确设置了 `SENSOR_DRAMATURG_PROVIDER=neon`（或 `SENSOR_DRAMATURG_MODEL=gemini-*`）。
- **Google Gemini 4（`neon`）：** 使用 GA 交互 API（`POST /v1beta/interactions`、`store: false` 默认值，每个工具的自适应 `thinking_level`，最多 `16,384` 个令牌，并在 `incomplete` 上进行一次重试），以及经过 0-输出令牌校准的 **决策 API**（`POST /v1beta/decisions`、`gemini-decision-1`），用于主动 BWS 和 4D 正则评分，以及 **`gemini-embedding-2`**（768 维 L2 归一化），用于 Nexus RRF。
- **Google Colab（`colab`）：** 通过 `@mcptoolshop/colab-compute@^0.2.0`（`L4,T4` 链，3 停止原因 `capCu`/`wallMs`/孤立 VM 清理）实现零隧道 `colab exec` 执行。
- **出站保密门：** 线性 $O(N)$ 扫描程序会在任何云套接字打开之前阻止 `rpg:authorOnlyNotes`、`cinematic:unreleasedSpoiler`、`marketing:embargoed`、`screenplay:ndaLocked`、`EMBARGO UNTIL`、API 密钥前缀和 PII（个人身份信息）（`degradedReason: "confidentiality-blocked"`）。
- **跨领域剧情枢纽（`node:sqlite` FTS5 + 768 维 `Float32Array` RRF）：**
- 连接 6 个领域（`rpg`、`marketing`、`cinematic`、`screenplay`、`world-forge`、`canon`）和 7 个边缘谓词，位于 `<workspace>/.dramaturg-nexus/nexus.sqlite` 内部（`WorkspaceSandbox` `fs.realpathSync` 隔离）。
- 预先过滤 `PersonaNexusOverlay.forbiddenSources`，在 SQL `WHERE` 中（在 `fast-check` 下验证 `0.0%` 营销剧透泄漏），记录 SHA-256 `NexusReceipt` 出处，并检测跨领域矛盾（死亡/缺失的说话者、剧透冲突、未经证实的营销声明、区域跳跃）。
- **18/18 零冲突语音音板和 OpenTimelineIO 节奏循环：**
- 由 `@mcptoolshop/voice-soundboard-core@^1.3.0` 提供支持（`APPROVED_VOICE_IDS`、`SHIP_LIMITS` `<= 11,500` 个字符 / `<= 50` 个提示 `batches[]`，线性 $O(n)$ `parseSsmlLite`，普通话 `zf_`/`zm_` 零音高偏移保护，以及 `0` 个语音冲突，与 `sensor-humor` 的 6 个声音）。
- 每当口语超过授权镜头时长时，都会发出一个 OpenTimelineIO（`Timeline.1`）双重对话参考时间线（`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`）和一个 2 变体的特征传递 C3 `pacingPatchProposal`。

---

## 快速入门

### 通过 `npx`（MCP 客户端配置）运行

```json
{
  "mcpServers": {
    "storyboard": {
      "command": "npx",
      "args": ["-y", "@storyboard-os/mcp", "--workspace", "/path/to/packs", "--allow-write"]
    },
    "dramaturg": {
      "command": "npx",
      "args": ["-y", "@mcptoolshop/sensor-dramaturg", "--workspace", "/path/to/packs", "--allow-write"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

### 启用 Google Gemini 4（`neon`）、本地回环 Ollama（`ollama`）或 Google Colab（`colab`）

```bash
# Google Gemini 4 Neon + Decisions API + Gemini Embedding 2 (stateless store: false by default)
GEMINI_API_KEY=... SENSOR_DRAMATURG_PROVIDER=neon SENSOR_DRAMATURG_MODEL=gemini-4-neon \
  npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs

# Local Loopback Ollama ($0.00 GPU/CPU inference; :cloud tags forbidden)
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b \
  npx -y @mcptoolshop/sensor-dramaturg --workspace ./packs

# Progressive Tool Compass (v2.6.4+) gateway across writers-room or creative-worlds presets
npx -y @mcptoolshop/sensor-dramaturg compass --mode writers-room --embedder npu --workspace ./packs
```

---

## MCP 工具参考（11 个工具）

| 工具 | 只读 | 幂等 | 目的 |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | 配置活动领域、`1..4` 角色、`autonomy`（`0..3`）、`forceLocalOnly` 和规范包 |
| `dramaturg_mode_get` | `true` | `true` | 检查活动会话配置、4 个提供商的姿态以及所有 12 个垂直角色 |
| `dramaturg_status` | `true` | `true` | 报告 4 个提供商的运行状况、断路器、Gemini 决策/嵌入姿态、Colab CU 快照和 Nexus 工作区状态 |
| `dramaturg_critique_subgraph` | `true` | `true` | 在 `InspectedSubgraph` 上运行多角色诊断注释，并进行服务器端引用验证 |
| `dramaturg_pitch_variants` | `true` | `true` | 提案 `2..4` 主动 BWS 排序的对比 C3 `PatchVariant` 替代方案，这些方案已通过口味引擎规范的预先审核 |
| `dramaturg_punch_up_inspector` | `true` | `true` | 丰富深度 `content.*` 检查器字段，同时保持 C2 卡片 `title`（`<=80`）和 `summary`（`<=140`）的单行显示 |
| `dramaturg_motif_track` | `true` | `true` | 审核设置 → 回声 → 结局轨迹，以发现悬而未决的设置和未兑现的结局 |
| `dramaturg_canon_check` | `true` | `true` | 使用可选的 0-输出令牌 Gemini 决策 API 校准，对 4D 口味引擎规范一致性进行评分 |
| `dramaturg_table_read` | `true` | `true` | 生成 18/18 零冲突语音音板指令、`SHIP_LIMITS` `batches[]`、OTIO `Timeline.1` 和 C3 `pacingPatchProposal` |
| `dramaturg_nexus_ingest` | `false` | `true` | 将子图和跨领域实体编入索引到 `<workspace>/.dramaturg-nexus/nexus.sqlite`（`--allow-write` 或 `dryRun: true`） |
| `dramaturg_nexus_query` | `true` | `true` | 混合 FTS5 + 768 维 RRF 搜索，跨 6 个工作室领域进行搜索，并由 `PersonaNexusOverlay` 剧透隔离墙进行预先过滤 |

---

## 环境变量

| 变量 | 默认值 | 描述 |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon`（别名 `gemini`、`google`）\| `colab` |
| `SENSOR_DRAMATURG_MODEL` | 特定于提供商 | `qwen2.5:7b`（`ollama`）、`gemini-4-neon`（`neon`）或 `qwen2.5:14b`（`colab`）；禁止在 `ollama` 上使用 `:cloud` 标签 |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | 未设置 | 仅在明确选择 `neon` 提供商或嵌入器时使用的 Google Gemini API 密钥 |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | 选择启用 `true` 以将 Gemini 交互存储在服务器端（默认情况下为无状态 `false`） |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | 设置 `off` 以禁用 0-输出令牌 Gemini 决策 API（`gemini-decision-1`）BWS 和 4D 规范校准 |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Google Colab GPU 回退链（`capCu` `3.0` 通过 `SENSOR_DRAMATURG_COLAB_CAP_CU`，`wallMs` `30m`） |
| `SENSOR_DRAMATURG_WORKSPACE` | 未设置 | 用于 `.dramaturg-nexus/nexus.sqlite` 的默认受限工作区目录（由 `--workspace` 覆盖） |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | 本地回环 Ollama 端点（始终禁止 `ollama.com`） |

---

## 安全性和威胁模型

- **零劫持本地默认设置：** 默认设置为 `deterministic`（`openWorldHint: false`、`0` 个套接字）。云服务提供商（`neon`、`colab`）绝不会在没有明确选择的情况下激活，并且在任何套接字打开之前，都会通过线性 $O(N)$ 出站机密性网关进行处理。
- **工作区隔离和 C3 非修改：** 绝不会修改 `.storyboard.json` 项目包；严格地将 `.dramaturg-nexus/nexus.sqlite`（`PRAGMA trusted_schema = OFF`）限制在 `--workspace` 内部，通过 `fs.realpathSync` 实现（写入操作需要 `--allow-write`）。
- **供应链和 VEX：** 通过 GitHub Actions OIDC 可信发布，采用 Sigstore SLSA v1 溯源、CycloneDX SBOM（`sensor-dramaturg.cdx.json`）、`SHA256SUMS.txt` 和 OpenVEX（`vex/openvex.json`）进行发布。请参阅 [`SECURITY.md`](SECURITY.md) 和 [`SUPPORT.md`](SUPPORT.md)。

---

## 开发

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## 许可证

MIT — 由 <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a> 构建。
