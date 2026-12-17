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

Un serveur MCP (`io.github.mcp-tool-shop-org/sensor-dramaturg`) compagnon pour les séances de création, basé sur des données probantes, pour **[Storyboard OS](https://github.com/mcp-tool-shop-org/storyboard-os)** dans les domaines du **RPG**, du **marketing**, du **cinéma** et de l’**écriture de scénarios**.

`sensor-dramaturg` offre à votre LLM un ensemble dramaturgique structuré : 12 personnages verticaux à cinq niveaux, une variante contrastive de mise à l’échelle « meilleur-pire » (BWS), des vérifications de dérive du canon du moteur de goût 4D et des directives de lecture à voix haute à partir d’une table de sons. Tout cela, tout en préservant strictement les fonctionnalités de Storyboard OS C2 (cartes faciles à consulter) et C3 (révision contrastive des correctifs avec intervention humaine).

---

## Comment l’utiliser avec Storyboard OS (`v1.8.0+`)

1. **Inspecter un cône causal délimité :** Appeler `storyboard_inspect_subgraph` sur `@storyboard-os/mcp` pour créer une fenêtre à $k$ sauts, optimisée en termes de jetons, avec son ensemble complet `canonicalBoardDigest`.
2. **Critiquer, proposer, auditer le canon ou effectuer une lecture à voix haute :** Transmettre `subgraph` à `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`).
3. **Examiner côte à côte dans le navigateur :** Envoyer les `patchProposal` renvoyés à `storyboard_propose_patch` (`@storyboard-os/mcp`) dans un rapport de 1:1. Storyboard OS hydrate les coordonnées DAG déterministes avec un espacement de 8 pixels et affiche les `.storyboard-patch.json` en attente en direct dans `PatchReviewDrawer` via `"Link Folder"`, sans aucune modification directe du pack.

---

## Fonctionnalités

- **12 Personas verticales à cinq niveaux (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`) :**
- **RPG :** `quest-architect` (arborescence des choix et mécanismes de progression malgré l’échec), `grimdark-lorekeeper` (rareté des factions et coût du monde), `reactive-psychologist` (mémoire des compagnons et frictions morales)
- **Marketing :** `skeptical-cmo` (validation avant la promotion et respect des engagements), `launch-marshal` (chemin critique DAG et contrôle des étapes), `direct-response-chief` (suppression des obstacles entre l’accroche et l’appel à l’action)
- **Cinéma :** `previs-producer` (optimisation des coûts et gestion des risques de production), `auteur-dp` (géométrie du champ visuel, grammaire de l’objectif et transitions visuelles), `trailer-cutter` (montée en puissance du prologue et coupes abruptes)
- **Scénario :** `showrunner-doctor` (tournants de l’acte, collisions de l’intrigue secondaire et dynamique structurelle), `dialogue-punchup` (affinage du sous-texte et changements de tactique), `table-read-director` (rythme de la respiration, dialogues en parallèle et contraste vocal)
- **8 outils MCP sécurisés C3 avec 4 indices `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`) :**
- Chaque citation est vérifiée par rapport à `subgraph.frames` / `subgraph.connections` sur le serveur ; `dramaturg_pitch_variants` suit séquentiellement les nouveaux identifiants de trame et de connexion pour chaque variante (`introduced_in_variant`), sans risque de fuite d’identifiants entre les variantes.
- **Classement contrastif par méthode du « meilleur et du pire » (BWS) :** Évalue `2..4` alternatives structurelles en fonction de la divergence de Jaccard entre les types d’opérations, de la divergence de la trame cible, du delta de topologie et de l’orthogonalité de la posture de la persona.
- **Évaluation de la dérive du canon du moteur de goût 4D :** Évalue `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness` et `thematicPayoff` avec une pénalité harmonique basée sur la dimension la plus faible (`pass | warn | block`).
- **Directives pour la lecture à voix haute à partir d’une table de sons vocaux :** Génère `ComedicVoiceDirectiveV2` (correspondance réciproque entre Kokoro `speed` ↔ Piper VITS `length_scale`, `[0.35, 0.78]`, limites de clarté VITS, protection tonale en mandarin `zf_`/`zm_` sans modification de la hauteur), `MusicalVoiceDirective` et insère `cast` + `dialogueScript` pour `@mcptoolshop/voice-soundboard-mcp`.
- **Inférence locale sans dépendance au cloud :** Fonctionne de manière déterministe dès le départ (`$0.00`, aucune requête réseau) ou par rapport à un démon Ollama local (`SENSOR_DRAMATURG_PROVIDER=ollama`) ; les balises `:cloud` et les hôtes `ollama.com` sont bloqués (`CLOUD_ENDPOINT_FORBIDDEN`).

---

## Démarrage rapide

### Exécuter via `npx` (configuration du client MCP)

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

Ou générer une configuration de passerelle **Tool Compass (`v2.6.0+`)** progressive regroupant `storyboard`, `dramaturg`, `world`, `voice` et `humor` :

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### Activer Ollama local en boucle (inférence GPU/CPU `$0.00`)

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## Référence des outils MCP (8 outils)

| Outil | Lecture seule | Idempotent | Objectif |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | Définir le domaine vertical actif (`rpg`, `marketing`, `cinematic`, `screenplay`), les personnages de l’ensemble (`1..4`), `autonomyLevel` (`0..3`) et le paquet de canon |
| `dramaturg_mode_get` | `true` | `true` | Inspecter la configuration de la session active, les personnages sélectionnés et l’état du fournisseur d’inférence local |
| `dramaturg_critique_subgraph` | `true` | `true` | Exécuter des notes de diagnostic multi-personnages sur un `InspectedSubgraph` avec vérification des citations côté serveur |
| `dramaturg_pitch_variants` | `true` | `false` | Présentez les variantes contrastives `StoryboardPatchProposal` classées selon BWS `2..4` (en omettant `position`/`size` pour la mise en page automatique du graphe acyclique orienté (DAG) de Storyboard OS). |
| `dramaturg_punch_up_inspector` | `true` | `false` | Améliorer les champs d’inspection approfondis `content.*` (`update_frame_content`) tout en conservant la carte C2 `title` (`<=80`) et `summary` (`<=140`) faciles à consulter |
| `dramaturg_motif_track` | `true` | `true` | Auditer les trajectoires de mise en place → écho → résolution sur les trames afin de mettre en évidence les éléments de mise en place en suspens et les résolutions non méritées |
| `dramaturg_canon_check` | `true` | `true` | Évaluer la cohérence du canon du moteur de goût 4D par rapport aux mots-clés de la doctrine, aux tropes interdits et à la terminologie requise |
| `dramaturg_table_read` | `true` | `true` | Générer des repères Voice Soundboard `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast` et `dialogueScript` |

---

## Variables d’environnement

| Variable | Valeur par défaut | Description |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (synthétiseur de règles zéro-IO) ou `ollama` (démon local en boucle avec repli déterministe automatique) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | Balise du modèle Ollama local (les balises contenant `:cloud` ou `-cloud` sont rejetées) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | Point de terminaison Ollama local (limité à `127.0.0.1`, `localhost`, `[::1]`, sauf si `SENSOR_DRAMATURG_ALLOW_LAN=true`) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | Définir `true` pour autoriser les hôtes Ollama du réseau local privé (`ollama.com` reste interdit) |

---

## Sécurité et modèle de menace

- **Données traitées :** Uniquement les arguments d’outils JSON en mémoire (`InspectedSubgraph`, chaînes de canon et paramètres de session) reçus via `stdio` JSON-RPC (`>= Node.js 22.13.0`).
- **Données NON traitées :** Aucune lecture ou écriture du Project Pack `.storyboard.json` sur le disque, aucun piratage de secrets d’environnement, aucun accès au navigateur/aux cookies et aucun appel d’API cloud externe.
- **Pas de télémétrie :** `@mcptoolshop/sensor-dramaturg` n’émet aucune télémétrie, analyse ou balise de rapport d’erreur.
- **Sécurité et confinement :** Plancher de sécurité textuelle en 6 étapes (NFKC/homoglyphes/caractères de contrôle), suppression côté serveur des ID halluciné, C2, limitation de la longueur de ligne unique et C3, propositions de correctifs avec intervention humaine. Voir [`SECURITY.md`](SECURITY.md) pour connaître les limites d’assurance et le signalement des vulnérabilités.

---

## Développement

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## Licence

MIT — Créé par <a href="https://mcp-tool-shop.github.io/">MCP Tool Shop</a>.
