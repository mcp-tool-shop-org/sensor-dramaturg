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

Um servidor MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) para a sala de roteiristas, com base em evidências, para o **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**, abrangendo os setores de **RPG**, **Marketing**, **Cinema** e **Roteiro**.

`sensor-dramaturg` oferece ao seu LLM um conjunto dramatúrgico disciplinado — 12 personas verticais de cinco camadas, variante contrastiva de Escala Melhor-Pior (BWS) para apresentação, verificações de desvio do cânone do Motor de Gosto 4D e diretivas de leitura em voz alta da tabela de sons — preservando estritamente o Conjunto de Recursos do Storyboard OS C2 (cartões de fácil visualização) e o Conjunto de Recursos C3 (revisão de patches contrastivos com validação humana).

---

## Como ele se integra ao Storyboard OS (`v1.8.0+`)

1. **Inspecione um cone causal delimitado:** Chame `storyboard_inspect_subgraph` em `@storyboard-os/mcp` para segmentar uma janela de $k$ saltos com eficiência de token, com seu conjunto completo `canonicalBoardDigest`.
2. **Critique, apresente, revise o cânone ou faça uma leitura em voz alta:** Passe `subgraph` para `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`).
3. **Revise lado a lado no navegador:** Alimente o `patchProposal` retornado 1:1 em `storyboard_propose_patch` (`@storyboard-os/mcp`). O Storyboard OS hidrata coordenadas DAG determinísticas de 8 pixels e exibe o `.storyboard-patch.json` em fila ao vivo em `PatchReviewDrawer` via `"Link Folder"` — sem mutação direta do pacote.

---

## Recursos

- **12 Personas Verticais de Cinco Camadas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
- **RPG:** `quest-architect` (agência ramificada e bloqueios de avanço), `grimdark-lorekeeper` (escassez de facções e custo do mundo), `reactive-psychologist` (memória do companheiro e atrito moral)
- **Marketing:** `skeptical-cmo` (prova antes do hype e higiene das alegações), `launch-marshal` (caminho crítico DAG para frente e propriedade do portão), `direct-response-chief` (remoção do atrito do gancho para o CTA)
- **Cinema:** `previs-producer` (economia de cobertura e risco de produção), `auteur-dp` (geometria da linha de visão, gramática da lente e transições visuais), `trailer-cutter` (escalada de abertura e cortes finais)
- **Roteiro:** `showrunner-doctor` (reviravoltas do ato, colisões da história secundária e propulsão estrutural), `dialogue-punchup` (refinamento do subtexto e mudanças de tática), `table-read-director` (ritmo da respiração, diálogo duplo e contraste vocal)
- **8 Ferramentas MCP Seguras C3 com 4 Dicas `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`):**
- Cada citação é verificada em relação a `subgraph.frames` / `subgraph.connections` no servidor; `dramaturg_pitch_variants` rastreia os IDs de quadro e conexão recém-criados sequencialmente por variante (`introduced_in_variant`) com vazamento de ID entre variantes.
- **Classificação Contrastiva de Escala Melhor-Pior (BWS):** Pontua `2..4` alternativas estruturais em relação à divergência Jaccard do tipo de operação, divergência do quadro de destino, delta de topologia e ortogonalidade da postura da persona.
- **Pontuação de Desvio do Cânone do Motor de Gosto 4D:** Avalia `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness` e `thematicPayoff` com uma penalidade harmônica da dimensão mais fraca (`pass | warn | block`).
- **Diretivas de Leitura em Voz Alta da Tabela de Sons:** Emite `ComedicVoiceDirectiveV2` (recíproco Kokoro `speed` ↔ Piper VITS `length_scale`, `[0.35, 0.78]` limites de clareza VITS, proteção tonal de deslocamento de tom zero em mandarim `zf_`/`zm_`), `MusicalVoiceDirective` e inserção de `cast` + `dialogueScript` para `@mcptoolshop/voice-soundboard-mcp`.
- **Inferência Local Sem Gastos na Nuvem:** Executa deterministicamente desde o início (`$0.00`, sem chamadas de rede) ou em um daemon Ollama de loopback local (`SENSOR_DRAMATURG_PROVIDER=ollama`); as tags `:cloud` medidas e os hosts `ollama.com` são bloqueados (`CLOUD_ENDPOINT_FORBIDDEN`).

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
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

Ou gere uma configuração de gateway **Tool Compass (`v2.6.0+`)** progressiva, que inclua `storyboard`, `dramaturg`, `world`, `voice` e `humor`:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### Habilite o Ollama de Loopback Local (Inferência de GPU/CPU `$0.00`)

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## Referência das Ferramentas MCP (8 Ferramentas)

| Ferramenta | Somente Leitura | Idempotente | Propósito |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Defina o setor vertical ativo (`rpg`, `marketing`, `cinematic`, `screenplay`), as personas do conjunto (`1..4`), `autonomyLevel` (`0..3`) e o conjunto de cânones |
| `dramaturg_mode_get` | `true` | `true` | Inspecione a configuração da sessão ativa, as personas selecionadas e o status do provedor de inferência local |
| `dramaturg_critique_subgraph` | `true` | `true` | Execute notas de diagnóstico multi-persona em um `InspectedSubgraph` com verificação de citação no lado do servidor |
| `dramaturg_pitch_variants` | `true` | `false` | Apresente as variantes contrastivas `2..4` classificadas pelo BWS `StoryboardPatchProposal` (omitindo `position`/`size` para o layout automático do DAG do Storyboard OS). |
| `dramaturg_punch_up_inspector` | `true` | `false` | Enriqueça os campos do inspetor profundo de `content.*` (`update_frame_content`) enquanto mantém o cartão C2 `title` (`<=80`) e `summary` (`<=140`) de fácil visualização |
| `dramaturg_motif_track` | `true` | `true` | Revise as trajetórias de configuração → eco → resultado em relação aos quadros para revelar configurações pendentes e resultados não alcançados |
| `dramaturg_canon_check` | `true` | `true` | Pontue a coerência do cânone do Motor de Gosto 4D em relação às palavras-chave da doutrina, tropos proibidos e terminologia necessária |
| `dramaturg_table_read` | `true` | `true` | Gere as dicas `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast` e `dialogueScript` da Tabela de Sons |

---

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (sintetizador de regras de zero IO) ou `ollama` (daemon de loopback local com fallback determinístico automático) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Tag do modelo Ollama local (tags que contêm `:cloud` ou `-cloud` são rejeitadas) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Ponto de extremidade Ollama local (restrito a `127.0.0.1`, `localhost`, `[::1]`, a menos que `SENSOR_DRAMATURG_ALLOW_LAN=true`) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | Defina `true` para permitir hosts Ollama de LAN privada (`ollama.com` permanece proibido) |

---

## Segurança e Modelo de Ameaças

- **Dados acessados:** Apenas argumentos de ferramentas JSON na memória (`InspectedSubgraph`, strings de cânone e configurações de persona da sessão) recebidos via `stdio` JSON-RPC (`>= Node.js 22.13.0`).
- **Dados NÃO acessados:** Zero leituras ou gravações do Pacote de Projeto `.storyboard.json` no disco, zero coleta de segredos do ambiente, zero acesso ao navegador/cookie e zero chamadas de API de nuvem externas.
- **Sem telemetria:** `@mcptoolshop/sensor-dramaturg` não emite telemetria, análises ou beacons de relatório de falhas.
- **Segurança e Confinamento:** Piso de segurança de texto NFKC/homoglifo/caracteres de controle de 6 estágios, remoção de ID alucinados no lado do servidor, C2 limite de comprimento de linha única e C3 propostas de patch com validação humana. Consulte [`SECURITY.md`](SECURITY.md) para obter os limites completos de garantia e o relatório de vulnerabilidades.

---

## Desenvolvimento

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## Licença

MIT — Criado por <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
