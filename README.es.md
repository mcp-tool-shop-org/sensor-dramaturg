<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.md">English</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

Un servidor MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) para la sala de guionistas, basado en pruebas, que proporciona herramientas para **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)** en los ámbitos de **RPG**, **Marketing**, **Cine** y **Guion**.

`sensor-dramaturg` proporciona a su LLM un conjunto dramatúrgico disciplinado: **12 personajes verticales de cinco niveles**, una variante contrastiva de **Escala Activa de Mejor a Peor (BWS)** con una evaluación rigurosa del **canon del Motor de Gustos Pre-BWS**, un **enrutador de inferencia de 4 proveedores** (`deterministic`, bucle local `ollama`, Google Gemini 4 `neon` Interacciones + Decisiones + `gemini-embedding-2` y Google Colab `colab`), un **Nexus Dramatúrgico Interdominios RRF de `node:sqlite` + 768 dimensiones** y **18/18 paneles de sonido de voz sin colisiones + OpenTimelineIO lecturas de guion**, al tiempo que preserva estrictamente la función de Storyboard OS C2 (tarjetas de fácil consulta) y la función C3 (revisión contrastiva con validación humana).

---

## Cómo se integra con Storyboard OS (`v1.8.0+`)

1. **Inspeccione un cono causal delimitado:** Llame a `storyboard_inspect_subgraph` en `@storyboard-os/mcp` para obtener una ventana de $k$ saltos eficiente en tokens con su tabla completa `canonicalBoardDigest`.
2. **Critique, presente, consulte el Nexus, audite el canon o realice una lectura de guion:** Pase ese `subgraph` a `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`).
3. **Revise lado a lado en el navegador:** Alimente el `patchProposal` devuelto (o la lectura de guion `pacingPatchProposal`) en una proporción de 1:1 en `storyboard_propose_patch` (`@storyboard-os/mcp`). Storyboard OS hidrata coordenadas DAG deterministas de 8 píxeles y muestra el `.storyboard-patch.json` en cola en vivo en `PatchReviewDrawer` a través de `"Link Folder"`, sin modificaciones directas del paquete.

---

## Características

- **12 personajes verticales de cinco capas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **Marketing:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **Cine:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **Guion:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **Arquitectura de 4 proveedores (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units):**
  - **Valores predeterminados sin secuestro:** Se ejecuta de forma determinista de fábrica (`openWorldHint: false`, `0` sockets). Las variables de entorno `GEMINI_API_KEY` / `GOOGLE_API_KEY` nunca desvían la ejecución local salvo que se configure explícitamente `SENSOR_DRAMATURG_PROVIDER=neon` (o `SENSOR_DRAMATURG_MODEL=gemini-*`).
  - **Google Gemini 4 (`neon`):** Utiliza la API Interactions GA (`POST /v1beta/interactions`, `store: false` por defecto, `thinking_level` adaptativo por herramienta hasta `16.384` tokens con reintento reducido ante `incomplete`), la **API Decisions** calibrada de 0 tokens de salida (`POST /v1beta/decisions`, `gemini-decision-1`) para BWS activo y puntuación de canon 4D, y **`gemini-embedding-2`** (768 dimensiones normalizadas L2) para RRF en Nexus.
  - **Google Colab (`colab`):** Ejecución `colab exec` sin túneles mediante `@mcptoolshop/colab-compute@^0.2.0` (cadena `L4,T4`, regla de 3 paradas `capCu`/`wallMs`/apagado de VM huérfanas).
  - **Compuerta de confidencialidad de salida:** Un escáner lineal $O(N)$ bloquea `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, prefijos de secretos de API y PII antes de abrir cualquier socket en la nube (`degradedReason: "confidentiality-blocked"`).
- **Nexus Dramatúrgico Interdominios (`node:sqlite` FTS5 + RRF `Float32Array` de 768 dimensiones):**
  - Conecta 6 dominios (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) y 7 predicados de aristas dentro de `<workspace>/.dramaturg-nexus/nexus.sqlite` (confinamiento `WorkspaceSandbox` con `fs.realpathSync`).
  - Pre-filtra `PersonaNexusOverlay.forbiddenSources` en `WHERE` de SQL (`0,0 %` de filtración de spoilers de Marketing verificado con `fast-check`), registra procedencia SHA-256 `NexusReceipt` y detecta contradicciones entre dominios (hablantes muertos/ausentes, colisiones de spoilers, afirmaciones de marketing sin respaldo, saltos de zona).
- **Panel de sonido vocal 18/18 sin colisiones y bucle de ritmo OpenTimelineIO:**
  - Impulsado por `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `batches[]` compatibles con `SHIP_LIMITS` de `<= 11.500` caracteres / `<= 50` intervenciones, `parseSsmlLite` lineal $O(n)$, protección sin desplazamiento tonal para voces en mandarín `zf_`/`zm_` y `0` colisiones con las 6 voces de `sensor-humor`).
  - Emite una línea de tiempo de referencia de diálogo dual OpenTimelineIO (`Timeline.1`: `A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) y una propuesta `pacingPatchProposal` Feature Pass C3 de 2 variantes cuando el diálogo hablado supera la duración prevista del plano.

---

## Inicio rápido

### Ejecute a través de `npx` (Configuración del cliente MCP)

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

### Habilite Google Gemini 4 (`neon`), Local Loopback Ollama (`ollama`) o Google Colab (`colab`)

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

## Referencia de herramientas MCP (11 herramientas)

| Herramienta | Solo lectura | Idempotente | Propósito |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Configure el vertical activo, los `1..4` personajes, `autonomy` (`0..3`), `forceLocalOnly` y el paquete de canon. |
| `dramaturg_mode_get` | `true` | `true` | Inspeccione la configuración de la sesión activa, la postura de los 4 proveedores y los 12 personajes verticales. |
| `dramaturg_status` | `true` | `true` | Informe sobre el estado de los 4 proveedores, los interruptores de circuito, la postura de Gemini Decisions/Embedding, la instantánea de la unidad de cómputo de Colab y el estado del espacio de trabajo de Nexus. |
| `dramaturg_critique_subgraph` | `true` | `true` | Ejecute notas de diagnóstico multi-personaje sobre un `InspectedSubgraph` con verificación de citas del lado del servidor. |
| `dramaturg_pitch_variants` | `true` | `true` | Proponga `2..4` alternativas C3 `PatchVariant` contrastivas clasificadas mediante BWS activo y pre-verificadas frente a bloqueos de canon del Motor de Gustos. |
| `dramaturg_punch_up_inspector` | `true` | `true` | Enriquezca los campos detallados del inspector `content.*`, manteniendo las tarjetas C2 `title` (`<=80`) y `summary` (`<=140`) en formato de una sola línea. |
| `dramaturg_motif_track` | `true` | `true` | Audite las trayectorias de configuración → eco → resolución en los fotogramas para detectar configuraciones pendientes y resoluciones no justificadas. |
| `dramaturg_canon_check` | `true` | `true` | Puntuación de la coherencia del canon del Motor de Gustos 4D con la calibración opcional de la API de Decisiones de Gemini con 0 tokens de salida. |
| `dramaturg_table_read` | `true` | `true` | Genere 18/18 directivas del panel de sonido de voz sin colisiones, `SHIP_LIMITS` `batches[]`, OTIO `Timeline.1` y C3 `pacingPatchProposal`. |
| `dramaturg_nexus_ingest` | `false` | `true` | Indexe los subgráficos y las entidades interdominios en `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` o `dryRun: true`). |
| `dramaturg_nexus_query` | `true` | `true` | Búsqueda híbrida FTS5 + 768 dimensiones RRF en 6 dominios de estudio pre-filtrados por los muros de contención de spoilers `PersonaNexusOverlay`. |

---

## Variables de entorno

| Variable | Predeterminado | Descripción |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (alias `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | específico del proveedor | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`) o `qwen2.5:14b` (`colab`); las etiquetas `:cloud` están prohibidas en `ollama` |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | no establecido | Clave de la API de Google Gemini utilizada solo cuando se selecciona explícitamente el proveedor `neon` o el incrustador. |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Active `true` para almacenar las interacciones de Gemini en el lado del servidor (el valor predeterminado es sin estado `false`). |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Establezca `off` para deshabilitar la API de Decisiones de Gemini con 0 tokens de salida (`gemini-decision-1`) para la calibración de BWS y el canon 4D. |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Cadena de respaldo de GPU de Google Colab (`capCu` `3.0` a través de `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`). |
| `SENSOR_DRAMATURG_WORKSPACE` | no establecido | Directorio de espacio de trabajo predeterminado para `.dramaturg-nexus/nexus.sqlite` (anulado por `--workspace`). |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Punto final de bucle local de Ollama (`ollama.com` siempre prohibido). |

---

## Modelo de seguridad y amenazas

- **Configuración local predeterminada sin modificaciones no autorizadas:** Por defecto, utiliza `deterministic` (`openWorldHint: false`, `0` sockets). Los proveedores de la nube (`neon`, `colab`) nunca se activan sin una aceptación explícita y pasan por la puerta de enlace de confidencialidad de salida lineal $O(N)$ antes de que se abra cualquier socket.
- **Aislamiento del espacio de trabajo y no modificación de C3:** Nunca modifica los paquetes de proyecto `.storyboard.json`; aísla estrictamente `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) dentro de `--workspace` mediante `fs.realpathSync` (se requiere `--allow-write` para las operaciones de escritura).
- **Cadena de suministro y VEX:** Publicado a través de GitHub Actions OIDC Trusted Publishing con Sigstore SLSA v1 de procedencia, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt` y OpenVEX (`vex/openvex.json`). Consulte [`SECURITY.md`](SECURITY.md) y [`SUPPORT.md`](SUPPORT.md).

---

## Desarrollo

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## Licencia

MIT — Creado por <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
