<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.md">English</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

Un serveur MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) pour l’équipe de scénaristes, basé sur des données probantes, pour **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)**, couvrant les domaines **RPG**, **Marketing**, **Cinéma** et **Scénario**.

`sensor-dramaturg` offre à votre LLM un ensemble dramaturgique structuré : **12 personnages verticaux à cinq niveaux**, une variante contrastive de **l’échelle active du meilleur au pire (BWS)** avec une sélection comparative basée sur le **canon du moteur de goût pré-BWS** et des restrictions strictes, un **routeur d’inférence à 4 fournisseurs** (`deterministic`, boucle locale `ollama`, Google Gemini 4 `neon` Interactions + Décisions + `gemini-embedding-2` et Google Colab `colab`), un **Nexus dramaturgique inter-domaines `node:sqlite` + 768 dimensions RRF**, et **18/18 voix sans collision + OpenTimelineIO lectures de scénario** — tout en préservant strictement les fonctionnalités de Storyboard OS (cartes faciles à consulter C2) et les fonctionnalités (révision comparative avec validation humaine C3).

---

## Comment l’utiliser avec Storyboard OS (`v1.8.0+`)

1. **Inspecter un cône causal délimité :** Appeler `storyboard_inspect_subgraph` sur `@storyboard-os/mcp` pour créer une fenêtre à $k$ étapes efficace en termes de jetons, avec son tableau de bord complet `canonicalBoardDigest`.
2. **Critiquer, proposer, interroger le Nexus, vérifier le canon ou effectuer une lecture de scénario :** Transmettre ces données `subgraph` à `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`).
3. **Examiner côte à côte dans le navigateur :** Envoyer les données renvoyées `patchProposal` (ou la lecture de scénario `pacingPatchProposal`) dans `storyboard_propose_patch` (`@storyboard-os/mcp`) dans un rapport de 1:1. Storyboard OS hydrate les coordonnées DAG déterministes avec un espacement de 8 pixels et affiche les éléments en attente `.storyboard-patch.json` en direct dans `PatchReviewDrawer` via `"Link Folder"` — sans modification directe du paquet.

---

## Fonctionnalités

- **12 personas verticaux à cinq couches (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`) :**
  - **RPG :** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
  - **Marketing :** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
  - **Cinéma :** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
  - **Scénario :** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **Architecture à 4 fournisseurs (`deterministic` | `ollama` | `neon` Google Gemini 4 | `colab` Compute Units) :**
  - **Paramètres par défaut sans détournement :** Fonctionne de manière déterministe dès l’installation (`openWorldHint: false`, `0` sockets). Les variables ambiantes `GEMINI_API_KEY` / `GOOGLE_API_KEY` ne détournent jamais l’exécution locale sauf si `SENSOR_DRAMATURG_PROVIDER=neon` (ou `SENSOR_DRAMATURG_MODEL=gemini-*`) est explicitement défini.
  - **Google Gemini 4 (`neon`) :** Utilise l’API Interactions GA (`POST /v1beta/interactions`, `store: false` par défaut, `thinking_level` adaptatif par outil jusqu’à `16 384` jetons avec réessai réduit sur `incomplete`), l’**API Decisions** calibrée à 0 jeton de sortie (`POST /v1beta/decisions`, `gemini-decision-1`) pour le BWS actif et le score canon 4D, ainsi que **`gemini-embedding-2`** (768 dimensions normalisées L2) pour le RRF Nexus.
  - **Google Colab (`colab`) :** Exécution `colab exec` sans tunnel via `@mcptoolshop/colab-compute@^0.2.0` (chaîne `L4,T4`, règle des 3 arrêts `capCu`/`wallMs`/arrêt des VM orphelines).
  - **Barrière de confidentialité sortante :** Un analyseur linéaire $O(N)$ bloque `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, les préfixes de secrets API et les données personnelles avant toute ouverture de socket cloud (`degradedReason: "confidentiality-blocked"`).
- **Nexus dramaturgique inter-domaines (`node:sqlite` FTS5 + RRF `Float32Array` à 768 dimensions) :**
  - Relie 6 domaines (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) et 7 prédicats d’arêtes dans `<workspace>/.dramaturg-nexus/nexus.sqlite` (confinement `WorkspaceSandbox` via `fs.realpathSync`).
  - Pré-filtre `PersonaNexusOverlay.forbiddenSources` dans la clause SQL `WHERE` (`0,0 %` de fuite de spoilers marketing vérifié avec `fast-check`), enregistre la provenance SHA-256 `NexusReceipt` et détecte les contradictions inter-domaines (interlocuteurs morts/absents, collisions de spoilers, affirmations marketing non étayées, sauts de zone).
- **Table de sons vocale 18/18 sans collision et boucle de rythme OpenTimelineIO :**
  - Propulsé par `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `batches[]` conformes à `SHIP_LIMITS` `<= 11 500` caractères / `<= 50` répliques, `parseSsmlLite` linéaire $O(n)$, protection sans décalage tonal pour les voix mandarines `zf_`/`zm_`, et `0` collision vocale avec les 6 voix de `sensor-humor`).
  - Génère une chronologie de référence à double dialogue OpenTimelineIO (`Timeline.1` : `A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) ainsi qu’une proposition `pacingPatchProposal` Feature Pass C3 à 2 variantes dès que le dialogue parlé dépasse la durée prévue du plan.

---

## Démarrage rapide

### Exécution via `npx` (configuration du client MCP)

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

### Activer Google Gemini 4 (`neon`), Local Loopback Ollama (`ollama`) ou Google Colab (`colab`)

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

## Référence aux outils MCP (11 outils)

| Outil | Lecture seule | Idempotent | Objectif |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Configurer le domaine vertical actif, les `1..4` personnages, `autonomy` (`0..3`), `forceLocalOnly` et le paquet canon |
| `dramaturg_mode_get` | `true` | `true` | Inspecter la configuration de la session active, la configuration à 4 fournisseurs et les 12 personnages verticaux |
| `dramaturg_status` | `true` | `true` | Signaler l’état des 4 fournisseurs, les disjoncteurs, l’état de Gemini Decisions/Embedding, l’instantané des unités de calcul Colab et l’état de l’espace de travail Nexus |
| `dramaturg_critique_subgraph` | `true` | `true` | Exécuter des notes de diagnostic multi-personnages sur un `InspectedSubgraph` avec une vérification des citations côté serveur |
| `dramaturg_pitch_variants` | `true` | `true` | Présentez `2..4`, une approche contrastive basée sur le classement Active-BWS, en mettant en avant C3 `PatchVariant` alternatives qui ont déjà été évaluées et qui ne présentent aucun conflit avec les critères de sélection de Taste Engine. |
| `dramaturg_punch_up_inspector` | `true` | `true` | Enrichir en profondeur les champs d’inspection `content.*` tout en maintenant `title` (`<=80`) et `summary` (`<=140`) des cartes C2 sur une seule ligne |
| `dramaturg_motif_track` | `true` | `true` | Vérifier les trajectoires de mise en place → écho → résolution à travers les images afin de mettre en évidence les mises en place en suspens et les résolutions non méritées |
| `dramaturg_canon_check` | `true` | `true` | Attribuer un score de cohérence canon 4D au moteur de goût, avec une calibration facultative de l’API Decisions de Gemini avec une sortie de 0 jeton |
| `dramaturg_table_read` | `true` | `true` | Générer 18/18 directives de la table de sons vocales sans collision, `SHIP_LIMITS` `batches[]`, OTIO `Timeline.1` et C3 `pacingPatchProposal` |
| `dramaturg_nexus_ingest` | `false` | `true` | Indexer les sous-graphes et les entités inter-domaines dans `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` ou `dryRun: true`) |
| `dramaturg_nexus_query` | `true` | `true` | Recherche hybride FTS5 + 768 dimensions RRF dans 6 domaines de studio, pré-filtrée par les barrières de spoilers `PersonaNexusOverlay` |

---

## Variables d’environnement

| Variable | Valeur par défaut | Description |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (alias `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | spécifique au fournisseur | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`) ou `qwen2.5:14b` (`colab`) ; `:cloud` les balises sont interdites sur `ollama` |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | non défini | Clé d’API Google Gemini utilisée uniquement lorsque le fournisseur `neon` ou l’encodeur est explicitement sélectionné |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | Choisir `true` pour stocker les interactions de Gemini côté serveur (par défaut, `false` sans état) |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | Définir `off` pour désactiver l’API Decisions de Gemini avec une sortie de 0 jeton (`gemini-decision-1`) pour la calibration BWS et du canon 4D |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | Chaîne de repli GPU de Google Colab (`capCu` `3.0` via `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`) |
| `SENSOR_DRAMATURG_WORKSPACE` | non défini | Répertoire d’espace de travail par défaut pour `.dramaturg-nexus/nexus.sqlite` (remplacé par `--workspace`) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Point de terminaison Ollama en boucle locale (`ollama.com` toujours interdit) |

---

## Sécurité et modèle de menace

- **Paramètres locaux par défaut sans détournement :** Par défaut, utilise `deterministic` (`openWorldHint: false`, `0` sockets). Les fournisseurs de services cloud (`neon`, `colab`) n’activent jamais les paramètres sans consentement explicite et appliquent la barrière de confidentialité sortante linéaire $O(N)$ avant l’ouverture de tout socket.
- **Confinement de l’espace de travail et non-modification de C3 :** Ne modifie jamais les `.storyboard.json` packs de projet ; confine `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) strictement à l’intérieur de `--workspace` via `fs.realpathSync` (`--allow-write` requis pour les opérations d’écriture).
- **Chaîne d’approvisionnement et VEX :** Publié via GitHub Actions OIDC Trusted Publishing avec la provenance Sigstore SLSA v1, CycloneDX SBOM (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt` et OpenVEX (`vex/openvex.json`). Voir [`SECURITY.md`](SECURITY.md) et [`SUPPORT.md`](SUPPORT.md).

---

## Développement

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## Licence

MIT — Créé par <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
