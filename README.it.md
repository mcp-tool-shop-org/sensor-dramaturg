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

Un potente strumento server MCP, progettato per supportare il lavoro di scrittura e la creazione di storie, basato su evidenze concrete (`io.github.mcp-tool-shop-org/sensor-dramaturg`), per **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**, applicabile a diversi ambiti come **RPG**, **Marketing**, **Cinematografia** e **Sceneggiatura**.

`sensor-dramaturg` fornisce al tuo LLM un insieme di strumenti drammaturgici ben definiti: 12 personaggi verticali a più livelli, una variante di confronto tramite il metodo Best-Worst Scaling (BWS), controlli di coerenza del canone tramite il motore 4D Taste Engine e direttive per la lettura a voce alta tramite una tavola di suoni. Il tutto preservando rigorosamente le funzionalità di Storyboard OS (carte facilmente consultabili C2 e revisione delle modifiche con intervento umano C3).

---

## Come si integra con Storyboard OS (`v1.8.0+`)

1. **Analizza un cono causale delimitato:** Utilizza `storyboard_inspect_subgraph` su `@storyboard-os/mcp` per estrarre una finestra di token efficiente di $k$ passaggi con il suo set completo `canonicalBoardDigest`.
2. **Critica, presenta, verifica la coerenza del canone o effettua una lettura a voce alta:** Trasmetti `subgraph` a `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`).
3. **Visualizza i risultati affiancati nel browser:** Invia `patchProposal` a `storyboard_propose_patch` (`@storyboard-os/mcp`). Storyboard OS genera coordinate DAG deterministiche con incrementi di 8 pixel e visualizza `.storyboard-patch.json` in tempo reale in `PatchReviewDrawer` tramite `"Link Folder"`, senza modifiche dirette al pacchetto.

---

## Funzionalità

- **12 Personas verticali a cinque livelli (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
- **RPG:** `quest-architect` (ramificazioni dell’azione e meccanismi di fallimento costruttivo), `grimdark-lorekeeper` (scarsità di fazioni e costi del mondo di gioco), `reactive-psychologist` (memoria dei compagni e attriti morali)
- **Marketing:** `skeptical-cmo` (verifica prima della promozione e correttezza delle affermazioni), `launch-marshal` (percorso critico DAG e controllo degli accessi), `direct-response-chief` (eliminazione degli ostacoli tra l’aggancio e la call to action)
- **Cinematografico:** `previs-producer` (ottimizzazione dei costi di ripresa e gestione dei rischi di produzione), `auteur-dp` (geometria dell’inquadratura, regole della composizione e transizioni visive), `trailer-cutter` (intensificazione dell’inizio e tagli dinamici)
- **Sceneggiatura:** `showrunner-doctor` (svolte narrative, collisioni tra sottotrame e progressione strutturale), `dialogue-punchup` (affinamento del sottotesto e cambiamenti tattici), `table-read-director` (ritmo del respiro, dialoghi a due voci e contrasto vocale)
- **8 strumenti MCP sicuri per C3 con 4 suggerimenti `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`):**
- Ogni citazione viene controllata rispetto a `subgraph.frames` / `subgraph.connections` sul server; `dramaturg_pitch_variants` traccia sequenzialmente i nuovi ID di frame e di connessione per ogni variante (`introduced_in_variant`), senza alcuna perdita di ID tra le varianti.
- **Classifica comparativa con metodo Best-Worst Scaling (BWS):** Valuta `2..4` alternative strutturali in base alla divergenza Jaccard tra le operazioni, alla divergenza del frame di riferimento, alla differenza di topologia e all’ortogonalità della posizione della persona.
- **Valutazione della deriva del canone del motore di gusto 4D:** Valuta `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness` e `thematicPayoff` con una penalità armonica per la dimensione più debole (`pass | warn | block`).
- **Direttive per la lettura a voce alta con la tavola dei suoni:** Genera `ComedicVoiceDirectiveV2` (corrispondenza reciproca tra Kokoro `speed` ↔ Piper VITS `length_scale`, `[0.35, 0.78]` limiti di chiarezza VITS, protezione tonale in mandarino `zf_`/`zm_` con spostamento di tono pari a zero), `MusicalVoiceDirective` e aggiunge `cast` + `dialogueScript` per `@mcptoolshop/voice-soundboard-mcp`.
- **Inferenza locale senza costi di cloud:** Funziona in modo deterministico fin da subito (`$0.00`, nessuna chiamata di rete) o rispetto a un daemon Ollama locale (`SENSOR_DRAMATURG_PROVIDER=ollama`); i tag `:cloud` e gli host `ollama.com` vengono bloccati (`CLOUD_ENDPOINT_FORBIDDEN`).

---

## Guida rapida

### Esegui tramite `npx` (Configurazione del client MCP)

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

Oppure genera una configurazione gateway per il **Tool Compass (`v2.6.0+`)**, che include `storyboard`, `dramaturg`, `world`, `voice` e `humor`:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### Abilita Ollama in loopback locale (inferenza GPU/CPU `$0.00`)

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## Riferimento agli strumenti MCP (8 strumenti)

| Strumento | Solo lettura | Idempotente | Scopo |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Imposta la verticale attiva (`rpg`, `marketing`, `cinematic`, `screenplay`), i personaggi dell'insieme (`1..4`), `autonomyLevel` (`0..3`) e il pacchetto del canone. |
| `dramaturg_mode_get` | `true` | `true` | Visualizza la configurazione della sessione attiva, i personaggi selezionati e lo stato del provider di inferenza locale. |
| `dramaturg_critique_subgraph` | `true` | `true` | Esegui note diagnostiche multi-personaggio su un `InspectedSubgraph` con verifica delle citazioni lato server. |
| `dramaturg_pitch_variants` | `true` | `false` | Confronta le varianti `2..4` BWS classificate in base al metodo contrastivo `StoryboardPatchProposal` (omettendo `position`/`size` per il layout automatico del DAG di Storyboard OS). |
| `dramaturg_punch_up_inspector` | `true` | `false` | Arricchisci i campi dell'ispezione approfondita `content.*` (`update_frame_content`) mantenendo la carta C2 `title` (`<=80`) e `summary` (`<=140`) facilmente consultabili. |
| `dramaturg_motif_track` | `true` | `true` | Verifica le traiettorie di impostazione → sviluppo → risoluzione tra i frame per individuare impostazioni irrisolte e risoluzioni non guadagnate. |
| `dramaturg_canon_check` | `true` | `true` | Valuta la coerenza del canone tramite il motore 4D Taste Engine rispetto alle parole chiave della dottrina, ai tropi proibiti e alla terminologia richiesta. |
| `dramaturg_table_read` | `true` | `true` | Genera segnali per la tavola di suoni Voice Soundboard `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast` e `dialogueScript`. |

---

## Variabili d'ambiente

| Variabile | Predefinito | Descrizione |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (sintetizzatore di regole zero-IO) o `ollama` (daemon in loopback locale con fallback deterministico automatico) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Tag del modello Ollama locale (i tag contenenti `:cloud` o `-cloud` vengono rifiutati) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Endpoint Ollama locale (limitato a `127.0.0.1`, `localhost`, `[::1]` a meno che non sia `SENSOR_DRAMATURG_ALLOW_LAN=true`) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | Imposta `true` per consentire host Ollama privati in LAN (`ollama.com` rimane proibito) |

---

## Sicurezza e modello di minaccia

- **Dati elaborati:** Solo argomenti degli strumenti JSON in memoria (`InspectedSubgraph`, stringhe del canone e impostazioni del personaggio della sessione) ricevuti tramite `stdio` JSON-RPC (`>= Node.js 22.13.0`).
- **Dati NON elaborati:** Nessuna lettura o scrittura del Project Pack `.storyboard.json` su disco, nessun recupero di segreti ambientali, nessun accesso al browser/cookie e nessuna chiamata API cloud esterna.
- **Nessun telemetria:** `@mcptoolshop/sensor-dramaturg` non emette telemetria, analisi o beacon di segnalazione di errori.
- **Sicurezza e isolamento:** Livello di sicurezza testuale a 6 stadi NFKC/omoglifi/caratteri di controllo, rimozione lato server degli ID allucinati, limitazione della lunghezza a una riga C2 e proposte di patch con intervento umano C3. Consulta [`SECURITY.md`](SECURITY.md) per i confini completi di garanzia e la segnalazione delle vulnerabilità.

---

## Sviluppo

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## Licenza

MIT — Realizzato da <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
