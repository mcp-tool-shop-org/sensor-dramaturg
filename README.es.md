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

Un servidor MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) para la sala de guionistas, basado en pruebas, que sirve como herramienta de apoyo para **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)** en los ámbitos de **RPG**, **Marketing**, **Cine** y **Guion**.

`sensor-dramaturg` proporciona a su LLM un conjunto dramatúrgico disciplinado: 12 personajes verticales de cinco niveles, variantes contrastivas de escala mejor-peor (BWS), comprobaciones de desviación del canon del motor de gusto 4D y directivas de lectura en voz alta de la tabla de sonidos. Todo esto, preservando estrictamente las características de Storyboard OS C2 (tarjetas de fácil visualización) y las características C3 (revisión de parches contrastivos con supervisión humana).

---

## Cómo se integra con Storyboard OS (`v1.8.0+`)

1. **Inspeccione un cono causal limitado:** Llame a `storyboard_inspect_subgraph` en `@storyboard-os/mcp` para obtener una ventana de $k$ saltos eficiente en términos de tokens con su conjunto completo `canonicalBoardDigest`.
2. **Critique, presente, audite el canon o realice una lectura en voz alta:** Pase ese `subgraph` a `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`).
3. **Revise lado a lado en el navegador:** Alimente el `patchProposal` devuelto 1:1 en `storyboard_propose_patch` (`@storyboard-os/mcp`). Storyboard OS hidrata coordenadas DAG deterministas de 8 píxeles y muestra el `.storyboard-patch.json` en cola en vivo en `PatchReviewDrawer` a través de `"Link Folder"`, sin modificaciones directas del paquete.

---

## Características

- **12 personajes verticales de cinco capas (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
  - **RPG:** `quest-architect` (agencia ramificada y bloqueos fail-forward), `grimdark-lorekeeper` (escasez de facciones y coste del mundo), `reactive-psychologist` (memoria de compañeros y fricción moral)
  - **Marketing:** `skeptical-cmo` (pruebas antes de exageraciones e higiene de afirmaciones), `launch-marshal` (ruta crítica DAG previa al lanzamiento y propiedad de puertas), `direct-response-chief` (eliminación de fricción del gancho al CTA)
  - **Cinematic:** `previs-producer` (economía de cobertura y riesgo de producción), `auteur-dp` (geometría de miradas, gramática de lentes y transiciones visuales), `trailer-cutter` (escalada en frío y cortes de cierre)
  - **Screenplay:** `showrunner-doctor` (giros de acto, colisiones de trama B y propulsión estructural), `dialogue-punchup` (afilado de subtexto y cambios de táctica), `table-read-director` (ritmo de respiración, diálogo dual y contraste vocal)
- **8 herramientas MCP seguras para C3 con `ToolAnnotations` de 4 pistas (`openWorldHint: false`, `destructiveHint: false`):**
  - Cada cita se depura contra `subgraph.frames` / `subgraph.connections` en el servidor; `dramaturg_pitch_variants` rastrea secuencialmente por variante los nuevos ID de fotogramas y conexiones (`introduced_in_variant`) sin fugas de ID entre variantes.
- **Clasificación contrastiva Best-Worst Scaling (BWS):** Evalúa `2..4` alternativas estructurales mediante divergencia de Jaccard de tipos de operación, divergencia de fotogramas objetivo, delta topológico y ortogonalidad de postura de personajes.
- **Puntuación 4D de deriva de canon (Taste Engine):** Evalúa `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness` y `thematicPayoff` con penalización armónica sobre la dimensión más débil (`pass | warn | block`).
- **Directivas de lectura de mesa para Voice Soundboard:** Emite `ComedicVoiceDirectiveV2` (velocidad recíproca Kokoro `speed` ↔ Piper VITS `length_scale`, límites de claridad VITS `[0.35, 0.78]` y protección tonal sin desplazamiento de tono para mandarín `zf_`/`zm_`), `MusicalVoiceDirective` y `cast` + `dialogueScript` listos para `@mcptoolshop/voice-soundboard-mcp`.
- **Inferencia local sin gasto en la nube:** Funciona de forma determinista de fábrica (`$0.00`, cero llamadas de red) o contra un daemon Ollama local en bucle (`SENSOR_DRAMATURG_PROVIDER=ollama`); las etiquetas con coste `:cloud` y los hosts `ollama.com` están bloqueados por código (`CLOUD_ENDPOINT_FORBIDDEN`).

---

## Inicio rápido

### Ejecute a través de `npx` (configuración del cliente MCP)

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

O genere una configuración de puerta de enlace de **Tool Compass (`v2.6.0+`)** progresiva que incluya `storyboard`, `dramaturg`, `world`, `voice` y `humor`:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### Habilite Ollama local en bucle (`$0.00` inferencia en GPU/CPU)

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## Referencia de herramientas MCP (8 herramientas)

| Herramienta | Solo lectura | Idempotente | Propósito |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Establezca el ámbito vertical activo (`rpg`, `marketing`, `cinematic`, `screenplay`), los personajes del conjunto (`1..4`), `autonomyLevel` (`0..3`) y el conjunto de canon |
| `dramaturg_mode_get` | `true` | `true` | Inspeccione la configuración de la sesión activa, los personajes seleccionados y el estado del proveedor de inferencia local |
| `dramaturg_critique_subgraph` | `true` | `true` | Ejecute notas de diagnóstico multi-personaje sobre un `InspectedSubgraph` con verificación de citas en el servidor |
| `dramaturg_pitch_variants` | `true` | `false` | Proponga `2..4` variantes contrastivas `StoryboardPatchProposal` clasificadas con BWS (omitiendo `position`/`size` para el diseño automático DAG de Storyboard OS) |
| `dramaturg_punch_up_inspector` | `true` | `false` | Enriquezca los campos del inspector profundo `content.*` (`update_frame_content`) manteniendo la tarjeta C2 `title` (`<=80`) y `summary` (`<=140`) de fácil visualización |
| `dramaturg_motif_track` | `true` | `true` | Audite las trayectorias de configuración → eco → resolución en los fotogramas para detectar configuraciones pendientes y resoluciones no justificadas |
| `dramaturg_canon_check` | `true` | `true` | Califique la coherencia del canon del motor de gusto 4D en relación con las palabras clave de la doctrina, los tropos prohibidos y la terminología requerida |
| `dramaturg_table_read` | `true` | `true` | Genere las indicaciones de la tabla de sonidos `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast` y `dialogueScript` |

---

## Variables de entorno

| Variable | Predeterminado | Descripción |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (sintetizador de reglas de cero IO) o `ollama` (daemon local en bucle con retroceso determinista automático) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Etiqueta del modelo Ollama local (se rechazan las etiquetas que contienen `:cloud` o `-cloud`) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Punto final de Ollama local (restringido a `127.0.0.1`, `localhost`, `[::1]` a menos que `SENSOR_DRAMATURG_ALLOW_LAN=true`) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | Establezca `true` para permitir hosts Ollama privados en la LAN (`ollama.com` sigue estando prohibido) |

---

## Seguridad y modelo de amenazas

- **Datos afectados:** Solo argumentos de herramientas JSON en memoria (`InspectedSubgraph`, cadenas de canon y configuración de personajes de sesión) recibidos a través de `stdio` JSON-RPC (`>= Node.js 22.13.0`).
- **Datos NO afectados:** Cero lecturas o escrituras del paquete de proyecto `.storyboard.json` en el disco, cero recopilación de secretos del entorno, cero acceso al navegador/cookies y cero llamadas a la API en la nube externa.
- **Sin telemetría:** `@mcptoolshop/sensor-dramaturg` no emite telemetría, análisis ni balizas de informes de fallos.
- **Seguridad y confinamiento:** Piso de seguridad de texto NFKC/homoglifos/caracteres de control de 6 etapas, eliminación de ID alucinados en el lado del servidor, C2 limitación de la longitud de una sola línea y C3 propuestas de parches con supervisión humana. Consulte [`SECURITY.md`](SECURITY.md) para conocer los límites de garantía completos y el informe de vulnerabilidades.

---

## Desarrollo

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## Licencia

MIT — Creado por <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
