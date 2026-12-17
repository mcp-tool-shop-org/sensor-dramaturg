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

エビデンスに基づいた、ライターズルームを支援するMCPサーバー（`io.github.mcp-tool-shop-org/sensor-dramaturg`）で、**[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**を**RPG**、**マーケティング**、**映画**、**脚本**の各分野で活用できます。

`sensor-dramaturg`は、LLMに体系化されたドラマツルギーのアンサンブルを提供します。具体的には、12個の5層構造のペルソナ、ベストワーストスケーリング（BWS）を用いた対照的なバリアントの提案、4D Taste Engineによるカノン逸脱のチェック、およびVoice Soundboardテーブルリードの指示です。ただし、Storyboard OSのFeature Pass C2（見やすいカード）とFeature Pass C3（人間による対照的なパッチレビュー）は厳密に維持されます。

---

## Storyboard OS（`v1.8.0+`）との連携方法

1. **限定された因果関係の範囲を検査:** `@storyboard-os/mcp`に対して`storyboard_inspect_subgraph`を呼び出し、完全な`canonicalBoardDigest`を持つトークン効率の良い$k$-hopウィンドウをスライスします。
2. **批評、提案、カノンの監査、またはテーブルリード:** その`subgraph`を`@mcptoolshop/sensor-dramaturg`（`dramaturg_critique_subgraph`、`dramaturg_pitch_variants`、`dramaturg_canon_check`、`dramaturg_table_read`）に渡します。
3. **ブラウザで並べて表示:** 返された`patchProposal`を1:1で`storyboard_propose_patch`（`@storyboard-os/mcp`）に送信します。Storyboard OSは、決定論的な8ピクセル間隔のDAG座標を生成し、キューに入れられた`.storyboard-patch.json`を`PatchReviewDrawer`でリアルタイムに表示します（`"Link Folder"`を介して）。これにより、直接的なパックの変更は一切行われません。

---

## 機能

- **12個の5層構造のペルソナ（`dramaturg-voice/v1.0`〜`Psyche`、`Theme`、`Rhetoric`、`Delivery`、`Stance`）:**
- **RPG:** `quest-architect`（分岐型エージェンシーとフォワードロック）、`grimdark-lorekeeper`（派閥の希少性と世界のコスト）、`reactive-psychologist`（コンパニオンの記憶と道徳的な摩擦）
- **マーケティング:** `skeptical-cmo`（ハイプの前に証拠を提示し、主張の整合性を保つ）、`launch-marshal`（フォワードDAGクリティカルパスとゲートの所有権）、`direct-response-chief`（フックからCTAへの摩擦を解消）
- **映画:** `previs-producer`（カバレッジの効率性と制作リスク）、`auteur-dp`（視線のジオメトリ、レンズの文法、視覚的なトランジション）、`trailer-cutter`（コールドオープンのエスカレーションとカット）
- **脚本:** `showrunner-doctor`（アクトの転換、Bストーリーの衝突、構造的な推進力）、`dialogue-punchup`（サブテキストの強化と戦術の変更）、`table-read-director`（息継ぎのペース、二重の対話、声のコントラスト）
- **4つのヒントを持つ8つのC3に安全なMCPツール（`ToolAnnotations`（`openWorldHint: false`、`destructiveHint: false`））：**
- すべての引用は、サーバー上で`subgraph.frames`/`subgraph.connections`に対して検証されます。`dramaturg_pitch_variants`は、新しく生成されたフレームと接続IDを、バリアントごとに順番に追跡します（`introduced_in_variant`）。バリアント間でIDが漏洩することはありません。
- **ベストワーストスケーリング（BWS）を用いた対照的なランキング:** 運用タイプのジャカードダイバージェンス、ターゲットフレームのダイバージェンス、トポロジーデルタ、およびペルソナの姿勢の直交性に基づいて、`2..4`の構造的な代替案を評価します。
- **4D Taste Engineによるカノン逸脱のスコアリング:** `doctrineAlignment`、`continuityCoherence`、`voiceDistinctiveness`、および`thematicPayoff`を、調和的な最小次元ペナルティ（`pass | warn | block`）を用いて評価します。
- **Voice Soundboardテーブルリードの指示:** `ComedicVoiceDirectiveV2`（相互のKokoro `speed` ↔ Piper VITS `length_scale`、`[0.35, 0.78]` VITSの明瞭度クリップ、中国語の`zf_`/`zm_`ゼロピッチシフトのトーン保護）、`MusicalVoiceDirective`、およびドロップインの`cast` + `dialogueScript`を`@mcptoolshop/voice-soundboard-mcp`に対して生成します。
- **ゼロクラウド消費のローカル推論:** 起動時に決定論的に動作します（`$0.00`、ネットワーク呼び出しなし）、またはローカルループバックのOllamaデーモン（`SENSOR_DRAMATURG_PROVIDER=ollama`）に対して実行できます。メーター付きの`:cloud`タグと`ollama.com`ホストはハードブロックされます（`CLOUD_ENDPOINT_FORBIDDEN`）。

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
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

または、`storyboard`、`dramaturg`、`world`、`voice`、および`humor`をバンドルしたプログレッシブな**ツールコンパス（`v2.6.0+`）**ゲートウェイ構成を生成します。

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### ローカルループバックOllama（`$0.00` GPU/CPU推論）を有効にする

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## MCPツールリファレンス（8つのツール）

| ツール | 読み取り専用 | べき等 | 目的 |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | アクティブな垂直方向（`rpg`、`marketing`、`cinematic`、`screenplay`）、アンサンブルペルソナ（`1..4`）、`autonomyLevel`（`0..3`）、およびカノンバンドルを設定します。 |
| `dramaturg_mode_get` | `true` | `true` | アクティブなセッション構成、選択されたペルソナ、およびローカル推論プロバイダーのステータスを検査します。 |
| `dramaturg_critique_subgraph` | `true` | `true` | サーバー側の引用検証を用いて、`InspectedSubgraph`に対してマルチペルソナ診断ノートを実行します。 |
| `dramaturg_pitch_variants` | `true` | `false` | BWSランク付けされた対照的な`StoryboardPatchProposal`バリアントを`2..4`で提案します（Storyboard OSのDAG自動レイアウトのために、`position`/`size`は省略します）。 |
| `dramaturg_punch_up_inspector` | `true` | `false` | 深い`content.*`インスペクターフィールド（`update_frame_content`）を強化し、同時にC2カードの`title`（`<=80`）と`summary`（`<=140`）を見やすく保ちます。 |
| `dramaturg_motif_track` | `true` | `true` | セットアップからエコー、そしてペイオフまでの軌跡をフレーム全体で監査し、未解決のセットアップと不当なペイオフを明らかにします。 |
| `dramaturg_canon_check` | `true` | `true` | 4D Taste Engineによるカノンの整合性を、ドクトリンのキーワード、禁止されたトポス、および必須の用語に対してスコアリングします。 |
| `dramaturg_table_read` | `true` | `true` | Voice Soundboardの`ComedicVoiceDirectiveV2`、`MusicalVoiceDirective`、`cast`、および`dialogueScript`キューを生成します。 |

---

## 環境変数

| 変数 | デフォルト | 説明 |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic`（ゼロIOルールシンセサイザー）または`ollama`（自動的な決定論的フォールバックを備えたローカルループバックデーモン） |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | ローカルOllamaモデルタグ（`:cloud`または`-cloud`を含むタグは拒否されます） |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | ローカルOllamaエンドポイント（`SENSOR_DRAMATURG_ALLOW_LAN=true`でない限り、`127.0.0.1`、`localhost`、`[::1]`に制限されます） |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | `true`を設定して、プライベートLANのOllamaホストを許可します（`ollama.com`は引き続き禁止されます）。 |

---

## セキュリティと脅威モデル

- **アクセス対象データ:** `stdio` JSON-RPC（`>= Node.js 22.13.0`）経由で受信した、メモリ上に存在するJSONツール引数（`InspectedSubgraph`、正規化された文字列、セッションのパーソナ設定）のみ。
- **アクセス対象外データ:** ディスク上のゼロ `.storyboard.json` プロジェクトパックの読み込みまたは書き込み、環境変数の秘密情報の取得、ブラウザ/Cookieへのアクセス、外部のクラウドAPIへの呼び出しは一切行われません。
- **テレメトリーなし:** `@mcptoolshop/sensor-dramaturg` は、テレメトリー、分析、またはクラッシュレポートの送信を行いません。
- **安全性と隔離:** 6段階のNFKC/同形文字/制御文字によるテキスト安全性の確保、サーバー側での幻覚的なIDの削除、C2 による1行の文字数制限、およびC3 による人間によるレビュー済みのパッチ提案。完全な保証範囲と脆弱性報告については、[`SECURITY.md`](SECURITY.md) を参照してください。

---

## 開発

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## ライセンス

MIT — https://mcp-tool-shop.github.io/のMCP Tool Shopが作成。
