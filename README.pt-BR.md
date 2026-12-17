<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.md">English</a>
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

Um servidor MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) para a sala de roteiristas, com base em evidências, para o **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**, abrangendo as áreas de **RPG**, **Marketing**, **Cinema** e **Roteiro**.

O `sensor-dramaturg` oferece ao seu LLM um conjunto dramatúrgico disciplinado — **12 personas verticais de cinco camadas**, variante contrastiva de **Escala Ativa de Melhor e Pior (BWS)** com **vetos rígidos do cânone do Pre-BWS Taste Engine**, um **roteador de inferência de 4 provedores** (`deterministic`, loopback local `ollama`, Google Gemini 4 `neon` Interações + Decisões + `gemini-embedding-2` e Google Colab `colab`), um **Nexus Dramatúrgico Cross-Domain de `node:sqlite` + 768 dimensões**, e **18/18 painéis de som com vozes sem colisões + OpenTimelineIO leituras de mesa** — preservando rigorosamente o Storyboard OS Feature Pass C2 (cartões de fácil visualização) e o Feature Pass C3 (revisão contrastiva com avaliação humana).

---

## Como ele se integra ao Storyboard OS (`v1.8.0+`)

1. **Inspecione um cone causal delimitado:** Chame `storyboard_inspect_subgraph` em `@storyboard-os/mcp` para criar uma janela de $k$ passos com eficiência de token, com seu conjunto completo `canonicalBoardDigest`.
2. **Critique, apresente, consulte o Nexus, revise o cânone ou faça uma leitura de mesa:** Passe esse `subgraph` para `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`).
3. **Revise lado a lado no navegador:** Alimente o `patchProposal` retornado (ou a leitura de mesa `pacingPatchProposal`) em uma proporção de 1:1 em `storyboard_propose_patch` (`@storyboard-os/mcp`). O Storyboard OS hidrata coordenadas DAG determinísticas de 8 pixels e exibe o `.storyboard-patch.json` enfileirado ao vivo em `PatchReviewDrawer` via `"Link Folder"` — sem mutação direta do pacote.

---

## Recursos

- **12 personas verticais de cinco camadas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **Marketing:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **Cinema:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **Roteiro:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **Arquitetura de 4 provedores (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units):**
  - **Padrões sem sequestro de execução:** Executa de forma determinística por padrão (`openWorldHint: false`, `0` sockets). Variáveis de ambiente `GEMINI_API_KEY` / `GOOGLE_API_KEY` nunca desviam a execução local, a menos que `SENSOR_DRAMATURG_PROVIDER=neon` (ou `SENSOR_DRAMATURG_MODEL=gemini-*`) seja definido explicitamente.
  - **Google Gemini 4 (`neon`):** Utiliza a Interactions API GA (`POST /v1beta/interactions`, `store: false` por padrão, `thinking_level` adaptativo por ferramenta até `16.384` tokens com nova tentativa reduzida em `incomplete`), a **Decisions API** calibrada com 0 tokens de saída (`POST /v1beta/decisions`, `gemini-decision-1`) para Active BWS e pontuação de cânone 4D, e **`gemini-embedding-2`** (768 dimensões normalizadas L2) para RRF no Nexus.
  - **Google Colab (`colab`):** Execução `colab exec` sem túnel via `@mcptoolshop/colab-compute@^0.2.0` (cadeia `L4,T4`, regra de 3 paradas `capCu`/`wallMs`/encerramento de VMs órfãs).
  - **Barreira de confidencialidade de saída:** Um scanner linear $O(N)$ bloqueia `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, prefixos de segredos de API e PII antes da abertura de qualquer socket na nuvem (`degradedReason: "confidentiality-blocked"`).
- **Nexus Dramatúrgico Cross-Domain (`node:sqlite` FTS5 + RRF `Float32Array` de 768 dimensões):**
  - Conecta 6 domínios (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) e 7 predicados de aresta em `<workspace>/.dramaturg-nexus/nexus.sqlite` (confinamento `WorkspaceSandbox` via `fs.realpathSync`).
  - Pré-filtra `PersonaNexusOverlay.forbiddenSources` na cláusula SQL `WHERE` (`0,0%` de vazamento de spoilers em Marketing verificado sob `fast-check`), registra proveniência SHA-256 `NexusReceipt` e detecta contradições entre domínios (personagens mortos/ausentes, colisões de spoiler, afirmações de marketing sem lastro, saltos de zona).
- **Painel de som vocal 18/18 sem colisões e ciclo de ritmo OpenTimelineIO:**
  - Equipado com `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `batches[]` compatíveis com `SHIP_LIMITS` de `<= 11.500` caracteres / `<= 50` falas, `parseSsmlLite` linear $O(n)$, proteção zero pitch-shift para vozes em mandarim `zf_`/`zm_` e `0` colisões com as 6 vozes do `sensor-humor`).
  - Emite uma linha do tempo de referência de diálogo duplo OpenTimelineIO (`Timeline.1`: `A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) e uma proposta `pacingPatchProposal` Feature Pass C3 de 2 variantes sempre que o diálogo falado excede a duração planejada do plano.

---

## Guia Rápido

### Execute via `npx` (Configuração do Cliente MCP)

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

### Ative o Google Gemini 4 (`neon`), Local Loopback Ollama (`ollama`) ou Google Colab (`colab`)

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

## Referência de Ferramentas MCP (11 Ferramentas)

| Ferramenta | Somente Leitura | Idempotente | Propósito |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Configure o vertical ativo, `1..4` personas, `autonomy` (`0..3`), `forceLocalOnly` e o conjunto de cânone |
| `dramaturg_mode_get` | `true` | `true` | Inspecione a configuração da sessão ativa, a postura de 4 provedores e todas as 12 personas verticais |
| `dramaturg_status` | `true` | `true` | Relate a integridade de 4 provedores, disjuntores, postura de Decisões/Incorporação do Gemini, instantâneo da UC do Colab e status do espaço de trabalho do Nexus |
| `dramaturg_critique_subgraph` | `true` | `true` | Execute notas de diagnóstico multi-persona em um `InspectedSubgraph` com verificação de citação do lado do servidor |
| `dramaturg_pitch_variants` | `true` | `true` | Apresente `2..4` alternativas contrastivas classificadas pelo Active-BWS, C3 `PatchVariant`, que já foram previamente avaliadas em relação aos critérios de qualidade do Taste Engine. |
| `dramaturg_punch_up_inspector` | `true` | `true` | Enriqueça profundamente os campos de inspeção `content.*` mantendo `title` (`<=80`) e `summary` (`<=140`) dos cartões C2 em linha única |
| `dramaturg_motif_track` | `true` | `true` | Audite as trajetórias de configuração → eco → resolução em quadros para revelar configurações pendentes e resoluções não justificadas |
| `dramaturg_canon_check` | `true` | `true` | Pontue a coerência do cânone do Taste Engine em 4D com calibração opcional da API de Decisões do Gemini com 0 tokens de saída |
| `dramaturg_table_read` | `true` | `true` | Gere 18/18 diretivas do Painel de Som com Vozes Sem Colisões, `SHIP_LIMITS` `batches[]`, OTIO `Timeline.1` e C3 `pacingPatchProposal` |
| `dramaturg_nexus_ingest` | `false` | `true` | Indexe subgrafos e entidades entre domínios em `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` ou `dryRun: true`) |
| `dramaturg_nexus_query` | `true` | `true` | Pesquisa híbrida FTS5 + 768 dimensões RRF em 6 domínios de estúdio, pré-filtrada por barreiras de spoiler `PersonaNexusOverlay` |

---

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (alias `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | específico do provedor | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`) ou `qwen2.5:14b` (`colab`); `:cloud` tags proibidas em `ollama` |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | não definido | Chave da API do Google Gemini usada apenas quando o provedor `neon` ou o incorporador é selecionado explicitamente |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Opte por `true` para armazenar as Interações do Gemini no lado do servidor (o padrão é `false` sem estado) |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Defina `off` para desativar a API de Decisões do Gemini com 0 tokens de saída (`gemini-decision-1`) BWS e calibração do cânone 4D |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Cadeia de fallback do Google Colab GPU (`capCu` `3.0` via `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`) |
| `SENSOR_DRAMATURG_WORKSPACE` | não definido | Diretório de espaço de trabalho padrão para `.dramaturg-nexus/nexus.sqlite` (substituído por `--workspace`) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Ponto de extremidade do Ollama de loopback local (`ollama.com` sempre proibido) |

---

## Modelo de Ameaças e Segurança

- **Prevenção de ataques de sequestro de configuração:** Por padrão, utiliza `deterministic` (`openWorldHint: false`, `0` sockets). Os provedores de nuvem (`neon`, `colab`) nunca ativam sem consentimento explícito e aplicam o mecanismo linear de proteção de confidencialidade de saída $O(N)$ antes que qualquer socket seja aberto.
- **Restrição do espaço de trabalho e não modificação de C3:** Nunca modifica os pacotes de projeto `.storyboard.json`; restringe `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) estritamente dentro de `--workspace` através de `fs.realpathSync` (`--allow-write` necessário para operações de escrita).
- **Cadeia de fornecimento e VEX:** Publicado através das ações GitHub OIDC Trusted Publishing com a proveniência Sigstore SLSA v1, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt` e OpenVEX (`vex/openvex.json`). Consulte [`SECURITY.md`](SECURITY.md) e [`SUPPORT.md`](SUPPORT.md).

---

## Desenvolvimento

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## Licença

MIT — Criado por <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
