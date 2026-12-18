<p align="center">
  <a href="README.md">English</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

証拠に基づいた脚本執筆支援ツール「MCPサーバー」（`io.github.mcp-tool-shop-org/sensor-dramaturg`）は、**RPG、マーケティング、映画、脚本**の各分野において、**[ストーリーボードOS]**（https://github.com/mcp-tool-shop-org/storyboard-os）と連携して動作します。

`sensor-dramaturg`は、LLM（大規模言語モデル）に、体系化された脚本作成のプロセスを提供します。具体的には、**12種類の5層構造のペルソナ**、**アクティブ・ベストワースト・スケーリング（BWS）**を用いた対照的な提案、**事前BWSの好みのエンジン**による厳格な基準に基づく審査、**4つのプロバイダーによる推論ルーター**（`deterministic`、ローカルループバック`ollama`、Google Gemini 4 `neon` Interactions + Decisions + `gemini-embedding-2`、およびGoogle Colab `colab`）、**`node:sqlite` + 768次元のRRFクロスドメインドラマツルグ・ネクサス**、および**18/18の衝突回避型ボイス・サウンドボード + OpenTimelineIOの台本読み**を提供します。これにより、ストーリーボードOSの機能（視覚的に分かりやすいカード表示C2、人間による対照的なパッチレビューC3）を厳密に維持します。

---

## ストーリーボードOS（`v1.8.0+`）との連携

1. **限定された因果関係の円錐を検査する:** `@storyboard-os/mcp`に対して`storyboard_inspect_subgraph`を呼び出し、トークン効率の高い$k$ホップウィンドウを、その完全な構成要素`canonicalBoardDigest`とともにスライスします。
2. **批評、提案、Nexusへの問い合わせ、正典の監査、または台本読み:** `subgraph`を`@mcptoolshop/sensor-dramaturg`（`dramaturg_critique_subgraph`、`dramaturg_pitch_variants`、`dramaturg_canon_check`、`dramaturg_table_read`、`dramaturg_nexus_ingest`、`dramaturg_nexus_query`）に渡します。
3. **ブラウザで並べて比較:** 返された`patchProposal`（または台本読み`pacingPatchProposal`）を1:1の比率で`storyboard_propose_patch`（`@storyboard-os/mcp`）に入力します。ストーリーボードOSは、決定論的な8ピクセル単位のDAG座標を生成し、キューに入れられた`.storyboard-patch.json`を`"Link Folder"`を介して`PatchReviewDrawer`でリアルタイムに表示します。直接的なパックの変更は行われません。

---

## 機能

- **12種類の5層構造バーティカル・ペルソナ (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **マーケティング:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **シネマティック:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **脚本:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **4プロバイダー・アーキテクチャ (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units):**
  - **ゼロハイジャックのデフォルト設定:** 初期状態では決定論的に動作します（`openWorldHint: false`、ソケット数 `0`）。`SENSOR_DRAMATURG_PROVIDER=neon`（または `SENSOR_DRAMATURG_MODEL=gemini-*`）が明示的に設定されない限り、環境変数 `GEMINI_API_KEY` / `GOOGLE_API_KEY` がローカル実行を乗っ取ることはありません。
  - **Google Gemini 4 (`neon`):** GA Interactions API（`POST /v1beta/interactions`、デフォルト `store: false`、ツール別適応型 `thinking_level` 最大 `16,384` トークンおよび `incomplete` 時の1回ステップダウン再試行）、Active BWS と 4D 正典スコアリング用の 0出力トークン校正済み **Decisions API**（`POST /v1beta/decisions`、`gemini-decision-1`）、および Nexus RRF 用の **`gemini-embedding-2`**（768次元 L2正規化）を使用します。
  - **Google Colab (`colab`):** `@mcptoolshop/colab-compute@^0.2.0` を介したゼロトンネル `colab exec` 実行（`L4,T4` チェーン、`capCu` / `wallMs` / 孤立VM解体の3停止理由ルール）。
  - **送信機密ゲート:** クラウドソケットが開く前に、線形時間 $O(N)$ スキャナーが `rpg:authorOnlyNotes`、`cinematic:unreleasedSpoiler`、`marketing:embargoed`、`screenplay:ndaLocked`、`EMBARGO UNTIL`、APIシークレット接頭辞、および PII をブロックします（`degradedReason: "confidentiality-blocked"`）。
- **クロスドメイン・ドラマツルグ・ネクサス (`node:sqlite` FTS5 + 768次元 `Float32Array` RRF):**
  - `<workspace>/.dramaturg-nexus/nexus.sqlite`（`WorkspaceSandbox` `fs.realpathSync` 隔離）内で6つのドメイン（`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`）と7つのエッジ述語を接続します。
  - SQL `WHERE` 句で `PersonaNexusOverlay.forbiddenSources` を事前フィルタリングし（`fast-check` 下でマーケティングのネタバレ漏洩 `0.0%` を検証済み）、SHA-256 `NexusReceipt` 来歴を記録し、クロスドメイン矛盾（死亡/不在の話者、ネタバレ衝突、根拠のないマーケティング主張、ゾーンジャンプ）を検出します。
- **18/18 衝突ゼロの Voice Soundboard と OpenTimelineIO ペーシング・ループ:**
  - `@mcptoolshop/voice-soundboard-core@^1.3.0` を搭載（`APPROVED_VOICE_IDS`、`SHIP_LIMITS` `<= 11,500`文字 / `<= 50`キューの `batches[]`、線形時間 $O(n)$ `parseSsmlLite`、中国語 `zf_`/`zm_` ゼロピッチシフト保護、および `sensor-humor` の6ボイスとの衝突 `0`）。
  - 発話時間が設定されたショット時間を超過した場合に、OpenTimelineIO（`Timeline.1`）デュアルダイアログ参照タイムライン（`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`）と2バリアントの Feature Pass C3 `pacingPatchProposal` を出力します。

---

## クイックスタート

### `npx`（MCPクライアント構成）を介して実行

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

### Google Gemini 4（`neon`）、ローカルループバックOllama（`ollama`）、またはGoogle Colab（`colab`）を有効にする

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

## MCPツールリファレンス（11ツール）

| ツール | 読み取り専用 | べき等 | 目的 |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | アクティブな垂直方向、`1..4`ペルソナ、`autonomy`（`0..3`）、`forceLocalOnly`、および基準バンドルを設定 |
| `dramaturg_mode_get` | `true` | `true` | アクティブなセッション構成、4つのプロバイダーの状況、および12の垂直方向のペルソナを検査 |
| `dramaturg_status` | `true` | `true` | 4つのプロバイダーの健全性、サーキットブレーカー、Gemini Decisions/Embeddingの状況、Colab CUのスナップショット、およびネクサスワークスペースの状況を報告 |
| `dramaturg_critique_subgraph` | `true` | `true` | サーバー側の引用検証を用いて、`InspectedSubgraph`にわたるマルチペルソナの診断ノートを実行 |
| `dramaturg_pitch_variants` | `true` | `true` | 「`2..4`」という、アクティブなBWSランキングに掲載されている、対照的な「C3」と「`PatchVariant`」の代替案を、Taste Engineの基準に照らして事前に評価しました。 |
| `dramaturg_punch_up_inspector` | `true` | `true` | 深い`content.*`インスペクターフィールドを充実させながら、C2カードの`title`（`<=80`）と`summary`（`<=140`）を1行に維持 |
| `dramaturg_motif_track` | `true` | `true` | セットアップからエコー、そしてペイオフまでの流れをフレーム全体で監査し、未解決のセットアップと実現されていないペイオフを明らかに |
| `dramaturg_canon_check` | `true` | `true` | オプションの0出力トークンGemini Decisions APIによる調整を用いて、4D Taste Engineの基準の一貫性を評価 |
| `dramaturg_table_read` | `true` | `true` | 18/18の衝突回避型ボイス・サウンドボードの指示、`SHIP_LIMITS` `batches[]`、OTIO `Timeline.1`、およびC3 `pacingPatchProposal`を生成 |
| `dramaturg_nexus_ingest` | `false` | `true` | サブグラフとクロスドメインエンティティを`<workspace>/.dramaturg-nexus/nexus.sqlite`（`--allow-write`または`dryRun: true`）にインデックス化 |
| `dramaturg_nexus_query` | `true` | `true` | 6つのスタジオドメインにわたるハイブリッドFTS5 + 768次元のRRF検索を、`PersonaNexusOverlay`のネタバレ防止ウォールで事前にフィルタリング |

---

## 環境変数

| 変数 | デフォルト | 説明 |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon`（エイリアス`gemini`、`google`）\| `colab` |
| `SENSOR_DRAMATURG_MODEL` | プロバイダー固有 | `qwen2.5:7b`（`ollama`）、`gemini-4-neon`（`neon`）、または`qwen2.5:14b`（`colab`）。`:cloud`タグは`ollama`では禁止 |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | 未設定 | Google Gemini APIキー。`neon`プロバイダーまたはエンベッダーが明示的に選択された場合にのみ使用 |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | オプションで`true`を有効にして、Gemini Interactionsをサーバー側に保存（デフォルトはステートレスの`false`） |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | 0出力トークンGemini Decisions API（`gemini-decision-1`）によるBWSおよび4Dの基準評価を無効にするには、`off`を設定 |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Google Colab GPUフォールバックチェーン（`capCu` `3.0`を介して`SENSOR_DRAMATURG_COLAB_CAP_CU`、`wallMs` `30m`） |
| `SENSOR_DRAMATURG_WORKSPACE` | 未設定 | デフォルトの制限されたワークスペースディレクトリ（`.dramaturg-nexus/nexus.sqlite`、`--workspace`で上書き） |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | ローカルループバックOllamaエンドポイント（`ollama.com`は常に禁止） |

---

## セキュリティと脅威モデル

- **ゼロ・ハイジャックのローカルデフォルト:** デフォルトは`deterministic`（`openWorldHint: false`、`0`ソケット）です。クラウドプロバイダー（`neon`、`colab`）は、明示的なオプトインがない限り、決してアクティブになりません。また、どのソケットが開く前に、線形的な$O(N)$の送信機密ゲートを通過します。
- **ワークスペースの隔離とC3による不変性:** `.storyboard.json`プロジェクトパックは決して変更されません。`.dramaturg-nexus/nexus.sqlite`（`PRAGMA trusted_schema = OFF`）を厳密に`--workspace`内に隔離し、`fs.realpathSync`を使用します（書き込みには`--allow-write`が必要です）。
- **サプライチェーンとVEX:** Sigstore SLSA v1のプロビナンス、CycloneDXSBOM（`sensor-dramaturg.cdx.json`）、`SHA256SUMS.txt`、およびOpenVEX（`vex/openvex.json`）を使用して、GitHubアクションOIDCトラステッドパブリッシングを通じて公開されます。詳細については、[`SECURITY.md`](SECURITY.md)および[`SUPPORT.md`](SUPPORT.md)を参照してください。

---

## 開発

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## ライセンス

MIT — <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>によって作成されました。
