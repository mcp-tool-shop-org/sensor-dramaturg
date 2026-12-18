<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.md">English</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

Un ambiente di scrittura collaborativo basato su evidenze, il server MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`), per **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**, applicabile ai settori **RPG**, **Marketing**, **Cinematografico** e **Sceneggiatura**.

`sensor-dramaturg` fornisce al tuo LLM un insieme di strumenti drammaturgici ben definiti: **12 personaggi verticali a cinque livelli**, una variante contrastiva di **Active Best-Worst Scaling (BWS)** con **Pre-BWS Taste Engine** e rigidi filtri canonici, un **router di inferenza a 4 provider** (`deterministic`, loopback locale `ollama`, Google Gemini 4 `neon` Interactions + Decisions + `gemini-embedding-2` e Google Colab `colab`), un **Nexus drammaturgico Cross-Domain `node:sqlite` + 768-dim RRF**, e **18/18 voci per una soundboard a zero collisioni + OpenTimelineIO letture di scena**, preservando al contempo le funzionalità di Storyboard OS (card facilmente consultabili C2 e revisione contrastiva con intervento umano C3).

---

## Come si integra con Storyboard OS (`v1.8.0+`)

1. **Analizza un cono causale delimitato:** Chiama `storyboard_inspect_subgraph` su `@storyboard-os/mcp` per estrarre una finestra $k$-hop efficiente in termini di token con la sua struttura completa `canonicalBoardDigest`.
2. **Critica, presenta, interroga il Nexus, verifica il canone o fai una lettura di scena:** Passa `subgraph` a `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`).
3. **Visualizza i risultati affiancati nel browser:** Invia `patchProposal` (o la lettura di scena `pacingPatchProposal`) a `storyboard_propose_patch` (`@storyboard-os/mcp`) in rapporto 1:1. Storyboard OS genera coordinate DAG deterministiche a 8 pixel e visualizza `.storyboard-patch.json` in tempo reale in `PatchReviewDrawer` tramite `"Link Folder"`, senza modifiche dirette.

---

## Funzionalità

- **12 personaggi verticali a cinque livelli (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **Marketing:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **Cinematografico:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **Sceneggiatura:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **Architettura a 4 provider (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units):**
  - **Impostazioni predefinite anti-dirottamento:** Funziona in modo deterministico fin da subito (`openWorldHint: false`, `0` socket). Le variabili d'ambiente `GEMINI_API_KEY` / `GOOGLE_API_KEY` non dirottano mai l'esecuzione locale a meno che `SENSOR_DRAMATURG_PROVIDER=neon` (o `SENSOR_DRAMATURG_MODEL=gemini-*`) non sia impostato esplicitamente.
  - **Google Gemini 4 (`neon`):** Utilizza la Interactions API GA (`POST /v1beta/interactions`, `store: false` predefinito, `thinking_level` adattivo per strumento fino a `16.384` token con nuovo tentativo ridotto su `incomplete`), la **Decisions API** calibrata a 0 token di output (`POST /v1beta/decisions`, `gemini-decision-1`) per Active BWS e punteggio canonico 4D, e **`gemini-embedding-2`** (768 dimensioni normalizzate L2) per Nexus RRF.
  - **Google Colab (`colab`):** Esecuzione `colab exec` senza tunnel tramite `@mcptoolshop/colab-compute@^0.2.0` (catena `L4,T4`, regola di arresto a 3 condizioni `capCu`/`wallMs`/rimozione VM orfane).
  - **Gate di riservatezza in uscita:** Uno scanner lineare $O(N)$ blocca `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, prefissi di segreti API e PII prima dell'apertura di qualsiasi socket cloud (`degradedReason: "confidentiality-blocked"`).
- **Nexus drammaturgico Cross-Domain (`node:sqlite` FTS5 + RRF `Float32Array` a 768 dimensioni):**
  - Collega 6 domini (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) e 7 predicati di arco in `<workspace>/.dramaturg-nexus/nexus.sqlite` (confinamento `WorkspaceSandbox` tramite `fs.realpathSync`).
  - Pre-filtra `PersonaNexusOverlay.forbiddenSources` nella clausola SQL `WHERE` (`0,0%` di fuga di spoiler Marketing verificato con `fast-check`), registra la provenienza SHA-256 `NexusReceipt` e rileva contraddizioni cross-domain (interlocutori morti/assenti, collisioni di spoiler, claim di marketing non supportati, salti di zona).
- **Voice Soundboard 18/18 a zero collisioni e ciclo di ritmo OpenTimelineIO:**
  - Basato su `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `batches[]` conformi a `SHIP_LIMITS` `<= 11.500` caratteri / `<= 50` battute, `parseSsmlLite` lineare $O(n)$, protezione zero pitch-shift per voci mandarine `zf_`/`zm_` e `0` collisioni vocali con le 6 voci di `sensor-humor`).
  - Emette una timeline di riferimento a doppio dialogo OpenTimelineIO (`Timeline.1`: `A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) e una proposta `pacingPatchProposal` Feature Pass C3 a 2 varianti ogni volta che il dialogo parlato supera la durata prevista dell'inquadratura.

---

## Avvio Rapido

### Esegui tramite `npx` (Configurazione del Client MCP)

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

### Abilita Google Gemini 4 (`neon`), Local Loopback Ollama (`ollama`) o Google Colab (`colab`)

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

## Riferimento agli Strumenti MCP (11 Strumenti)

| Strumento | Solo Lettura | Idempotente | Scopo |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Configura il dominio verticale attivo, `1..4` personaggi, `autonomy` (`0..3`), `forceLocalOnly` e il pacchetto canonico |
| `dramaturg_mode_get` | `true` | `true` | Visualizza la configurazione della sessione attiva, la configurazione a 4 provider e tutti i 12 personaggi verticali |
| `dramaturg_status` | `true` | `true` | Segnala lo stato dei 4 provider, i circuit breaker, lo stato di Gemini Decisions/Embedding, lo snapshot delle CU di Colab e lo stato dell'area di lavoro di Nexus |
| `dramaturg_critique_subgraph` | `true` | `true` | Esegui note diagnostiche multi-personaggio su un `InspectedSubgraph` con verifica delle citazioni lato server |
| `dramaturg_pitch_variants` | `true` | `true` | Presenta `2..4`, un sistema di confronto attivo classificato da BWS, con C3 `PatchVariant` alternative pre-selezionate e verificate rispetto ai criteri di esclusione del Taste Engine. |
| `dramaturg_punch_up_inspector` | `true` | `true` | Arricchisce in profondità i campi ispettore `content.*` mantenendo `title` (`<=80`) e `summary` (`<=140`) delle card C2 su una sola riga |
| `dramaturg_motif_track` | `true` | `true` | Verifica le traiettorie di setup → eco → payoff tra i fotogrammi per individuare setup irrisolti e payoff non meritati |
| `dramaturg_canon_check` | `true` | `true` | Calcola la coerenza canonica 4D di Taste Engine con la calibrazione opzionale dell'API Decisions di Gemini a 0 token di output |
| `dramaturg_table_read` | `true` | `true` | Genera 18/18 direttive per la soundboard vocale a zero collisioni, `SHIP_LIMITS` `batches[]`, OTIO `Timeline.1` e C3 `pacingPatchProposal` |
| `dramaturg_nexus_ingest` | `false` | `true` | Indicizza i sottografi e le entità cross-domain in `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` o `dryRun: true`) |
| `dramaturg_nexus_query` | `true` | `true` | Ricerca ibrida FTS5 + 768-dim RRF tra 6 domini di studio pre-filtrati dai muri di protezione degli spoiler `PersonaNexusOverlay` |

---

## Variabili d'Ambiente

| Variabile | Predefinito | Descrizione |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (alias `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | specifico per il provider | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`) o `qwen2.5:14b` (`colab`); `:cloud` tag vietati su `ollama` |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | non impostato | Chiave API di Google Gemini utilizzata solo quando il provider `neon` o l'embedder sono esplicitamente selezionati |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Attiva `true` per memorizzare le interazioni di Gemini lato server (predefinito: stateless `false`) |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Imposta `off` per disabilitare l'API Decisions di Gemini a 0 token di output (`gemini-decision-1`) per la calibrazione BWS e canonica 4D |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Catena di fallback GPU di Google Colab (`capCu` `3.0` tramite `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`) |
| `SENSOR_DRAMATURG_WORKSPACE` | non impostato | Directory dell'area di lavoro predefinita per `.dramaturg-nexus/nexus.sqlite` (sovrascritta da `--workspace`) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Endpoint di loopback locale Ollama (`ollama.com` sempre vietato) |

---

## Sicurezza e Modello di Minaccia

- **Impostazione predefinita locale a prova di manipolazioni:** Imposta come valore predefinito `deterministic` (`openWorldHint: false`, `0` socket). I fornitori di servizi cloud (`neon`, `colab`) non attivano mai il servizio senza un consenso esplicito e applicano il controllo lineare $O(N)$ sulla riservatezza dei dati in uscita prima che qualsiasi socket venga aperto.
- **Isolamento dell'area di lavoro e immutabilità di C3:** Non modifica mai i pacchetti di progetto `.storyboard.json`; limita rigorosamente `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) all'interno di `--workspace` tramite `fs.realpathSync` (`--allow-write` richiesto per le operazioni di scrittura).
- **Catena di fornitura e VEX:** Pubblicato tramite GitHub Actions OIDC Trusted Publishing con Sigstore SLSA v1, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt` e OpenVEX (`vex/openvex.json`). Consultare [`SECURITY.md`](SECURITY.md) e [`SUPPORT.md`](SUPPORT.md).

---

## Sviluppo

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## Licenza

MIT — Realizzato da <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
