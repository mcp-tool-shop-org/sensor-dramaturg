<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.md">English</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

साक्ष्य-आधारित लेखकों के लिए सहयोगी एमसीपी सर्वर (`io.github.mcp-tool-shop-org/sensor-dramaturg`), जो **[स्टोरीबोर्ड ओएस](https://github.com/mcp-tool-shop-org/storyboard-os)** के लिए **आरपीजी**, **मार्केटिंग**, **सिनेमैटिक** और **स्क्रीनप्ले** क्षेत्रों में उपयोग किया जाता है।

`sensor-dramaturg` आपके एलएलएम को एक अनुशासित नाटकीय समूह प्रदान करता है — **12 पांच-स्तरीय ऊर्ध्वाधर व्यक्तित्व**, **सक्रिय सर्वश्रेष्ठ-सबसे खराब स्केलिंग (बीडब्ल्यूएस)** तुलनात्मक भिन्नता, जिसमें **प्री-बीडब्ल्यूएस टेस्ट इंजन कैनन हार्ड-वीटो** के साथ, **4-प्रदाता अनुमान राउटर** (`deterministic`, स्थानीय लूपबैक `ollama`, गूगल जेमिनी 4 `neon` इंटरैक्शन + निर्णय + `gemini-embedding-2`, और गूगल कोलाब `colab`), एक **`node:sqlite` + 768-आयामी आरआरएफ क्रॉस-डोमेन नाटकीय नेक्सस**, और **18/18 शून्य-टकराव वॉइस साउंडबोर्ड + OpenTimelineIO टेबल रीड** — जबकि स्टोरीबोर्ड ओएस फीचर पास C2 (आसानी से देखे जा सकने वाले कार्ड) और फीचर पास C3 (मानवीय-नियंत्रित तुलनात्मक पैच समीक्षा) को सख्ती से बनाए रखता है।

---

## यह स्टोरीबोर्ड ओएस (`v1.8.0+`) के साथ कैसे काम करता है

1. **एक सीमित कारण शंकु का निरीक्षण करें:** `@storyboard-os/mcp` पर `storyboard_inspect_subgraph` को कॉल करके एक टोकन-कुशल $k$-हॉप विंडो को उसके पूर्ण-बोर्ड `canonicalBoardDigest` के साथ स्लाइस करें।
2. **आलोचना करें, पिच करें, नेक्सस से प्रश्न करें, कैनन का ऑडिट करें, या टेबल-रीड करें:** उस `subgraph` को `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`, `dramaturg_nexus_ingest`, `dramaturg_nexus_query`) में पास करें।
3. **ब्राउज़र में साइड-बाय-साइड समीक्षा करें:** लौटाए गए `patchProposal` (या टेबल-रीड `pacingPatchProposal`) को 1:1 में `storyboard_propose_patch` (`@storyboard-os/mcp`) में फीड करें। स्टोरीबोर्ड ओएस नियतात्मक 8px-स्नैप्ड डीएजी निर्देशांक को हाइड्रेट करता है और कतारबद्ध `.storyboard-patch.json` को `PatchReviewDrawer` में `"Link Folder"` के माध्यम से लाइव प्रदर्शित करता है — कोई प्रत्यक्ष पैक परिवर्तन नहीं।

---

## विशेषताएं

- **12 पांच-स्तरीय ऊर्ध्वाधर व्यक्तित्व (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
- **आरपीजी:** `quest-architect` (`bm_lewis`), `grimdark-lorekeeper` (`bm_fable`), `reactive-psychologist` (`af_sarah`)
- **मार्केटिंग:** `skeptical-cmo` (`bf_alice`), `launch-marshal` (`am_eric`), `direct-response-chief` (`am_puck`)
- **सिनेमैटिक:** `previs-producer` (`af_jessica`), `auteur-dp` (`af_aoede`), `trailer-cutter` (`am_onyx`)
- **स्क्रीनप्ले:** `showrunner-doctor` (`bf_isabella`), `dialogue-punchup` (`af_sky`), `table-read-director` (`am_liam`)
- **4-प्रदाता आर्किटेक्चर (`deterministic` | `ollama` | `neon` गूगल जेमिनी 4 | `colab` कंप्यूट यूनिट):**
- **शून्य-हैक डिफ़ॉल्ट:** यह बॉक्स से बाहर नियतात्मक रूप से चलता है (`openWorldHint: false`, `0` सॉकेट)। परिवेश `GEMINI_API_KEY` / `GOOGLE_API_KEY` चर कभी भी स्थानीय निष्पादन को तब तक बाधित नहीं करते जब तक कि `SENSOR_DRAMATURG_PROVIDER=neon` (या `SENSOR_DRAMATURG_MODEL=gemini-*`) को स्पष्ट रूप से सेट नहीं किया जाता है।
- **गूगल जेमिनी 4 (`neon`):** यह जीए इंटरैक्शन एपीआई (`POST /v1beta/interactions`, `store: false` डिफ़ॉल्ट, प्रति-उपकरण `thinking_level` तक `16,384` टोकन के साथ, `incomplete` पर एक-शॉट स्टेप-डाउन पुनः प्रयास के साथ), 0-आउटपुट-टोकन कैलिब्रेटेड **निर्णय एपीआई** (`POST /v1beta/decisions`, `gemini-decision-1`) का उपयोग सक्रिय बीडब्ल्यूएस और 4डी कैनन स्कोरिंग के लिए, और **`gemini-embedding-2`** (768-आयामी L2-सामान्यीकृत) का उपयोग नेक्सस आरआरएफ के लिए करता है।
- **गूगल कोलाब (`colab`):** `@mcptoolshop/colab-compute@^0.2.0` (`L4,T4` श्रृंखला, 3-स्टॉप-रीज़न `capCu`/`wallMs`/अनाथ-वीएम टियरडाउन) के माध्यम से शून्य-टनल `colab exec` निष्पादन।
- **आउटबाउंड गोपनीयता गेट:** एक रैखिक $O(N)$ स्कैनर `rpg:authorOnlyNotes`, `cinematic:unreleasedSpoiler`, `marketing:embargoed`, `screenplay:ndaLocked`, `EMBARGO UNTIL`, एपीआई गुप्त उपसर्गों और पीआईआई को ब्लॉक करता है इससे पहले कि कोई भी क्लाउड सॉकेट खुले (`degradedReason: "confidentiality-blocked"`)।
- **क्रॉस-डोमेन नाटकीय नेक्सस (`node:sqlite` FTS5 + 768-आयामी `Float32Array` आरआरएफ):**
- 6 डोमेन (`rpg`, `marketing`, `cinematic`, `screenplay`, `world-forge`, `canon`) और 7 एज प्रेडिकेट्स को `<workspace>/.dramaturg-nexus/nexus.sqlite` (`WorkspaceSandbox` `fs.realpathSync` नियंत्रण) के अंदर जोड़ता है।
- `PersonaNexusOverlay.forbiddenSources` को एसक्यूएल `WHERE` (`0.0%` मार्केटिंग स्पॉइलर रिसाव `fast-check` के तहत सत्यापित) में प्री-फ़िल्टर करता है, SHA-256 `NexusReceipt` उत्पत्ति रिकॉर्ड करता है, और क्रॉस-डोमेन विरोधाभासों (मृत/अनुपस्थित वक्ता, स्पॉइलर टकराव, अप्रमाणित मार्केटिंग दावे, ज़ोन जंप) का पता लगाता है।
- **18/18 शून्य-टकराव वॉइस साउंडबोर्ड और OpenTimelineIO पेसिंग लूप:**
- `@mcptoolshop/voice-soundboard-core@^1.3.0` (`APPROVED_VOICE_IDS`, `SHIP_LIMITS` `<= 11,500`-वर्ण / `<= 50`-संकेत `batches[]`, रैखिक $O(n)$ `parseSsmlLite`, मंदारिन `zf_`/`zm_` शून्य-पिच-शिफ्ट गार्ड, और `0` `sensor-humor` के 6 आवाजों के साथ आवाज टकराव) द्वारा संचालित।
- एक OpenTimelineIO (`Timeline.1`) दोहरे-संवाद संदर्भ समयरेखा (`A1_Dialogue_Primary` + `A2_Dialogue_DualOverlap`) और एक 2-भिन्नता सुविधा पास C3 `pacingPatchProposal` उत्सर्जित करता है जब भी बोले गए संवाद अधिकृत शॉट अवधि से अधिक हो जाते हैं।

---

## त्वरित शुरुआत

### `npx` (एमसीपी क्लाइंट कॉन्फ़िगरेशन) के माध्यम से चलाएं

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

### गूगल जेमिनी 4 (`neon`), स्थानीय लूपबैक ओलामा (`ollama`), या गूगल कोलाब (`colab`) सक्षम करें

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

## एमसीपी उपकरण संदर्भ (11 उपकरण)

| उपकरण | केवल-पढ़ने योग्य | आइडेंमपोटेंट | उद्देश्य |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | सक्रिय ऊर्ध्वाधर, `1..4` व्यक्तित्व, `autonomy` (`0..3`), `forceLocalOnly`, और कैनन बंडल को कॉन्फ़िगर करें |
| `dramaturg_mode_get` | `true` | `true` | सक्रिय सत्र कॉन्फ़िगरेशन, 4-प्रदाता मुद्रा और सभी 12 ऊर्ध्वाधर व्यक्तित्व का निरीक्षण करें |
| `dramaturg_status` | `true` | `true` | 4-प्रदाता स्वास्थ्य, सर्किट ब्रेकर, जेमिनी निर्णय/एम्बेडिंग मुद्रा, कोलाब सीयू स्नैपशॉट और नेक्सस कार्यक्षेत्र स्थिति की रिपोर्ट करें |
| `dramaturg_critique_subgraph` | `true` | `true` | सर्वर-साइड उद्धरण सत्यापन के साथ `InspectedSubgraph` पर बहु-व्यक्तित्व नैदानिक नोट्स चलाएं |
| `dramaturg_pitch_variants` | `true` | `true` | पिच `2..4`, सक्रिय-बीडब्ल्यूएस-श्रेणीकृत तुलनात्मक C3 `PatchVariant` विकल्पों की पूर्व-जांच, ताकि उन्हें टेस्ट इंजन के स्वीकृत मानदंडों के अनुरूप बनाया जा सके। |
| `dramaturg_punch_up_inspector` | `true` | `true` | गहरे `content.*` इंस्पेक्टर फ़ील्ड को समृद्ध करें, जबकि C2 कार्ड `title` (`<=80`) और `summary` (`<=140`) को एकल-पंक्ति रखें |
| `dramaturg_motif_track` | `true` | `true` | सेटअप → इको → पेऑफ प्रक्षेपवक्रों का ऑडिट करें ताकि लटकते सेटअप और अप्रमाणित पेऑफ का पता लगाया जा सके |
| `dramaturg_canon_check` | `true` | `true` | वैकल्पिक 0-आउटपुट-टोकन जेमिनी निर्णय एपीआई अंशांकन के साथ 4डी टेस्ट इंजन कैनन सुसंगतता स्कोर करें |
| `dramaturg_table_read` | `true` | `true` | 18/18 शून्य-टकराव वॉइस साउंडबोर्ड निर्देश, `SHIP_LIMITS` `batches[]`, ओटीआईओ `Timeline.1`, और C3 `pacingPatchProposal` उत्पन्न करें |
| `dramaturg_nexus_ingest` | `false` | `true` | सबग्राफ और क्रॉस-डोमेन संस्थाओं को `<workspace>/.dramaturg-nexus/nexus.sqlite` (`--allow-write` या `dryRun: true`) में अनुक्रमित करें |
| `dramaturg_nexus_query` | `true` | `true` | 6 स्टूडियो डोमेन में `PersonaNexusOverlay` स्पॉइलर सीवॉल द्वारा प्री-फ़िल्टर किए गए हाइब्रिड FTS5 + 768-आयामी आरआरएफ खोज |

---

## पर्यावरण चर

| चर | डिफ़ॉल्ट | विवरण |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` \| `ollama` \| `neon` (उर्फ `gemini`, `google`) \| `colab` |
| `SENSOR_DRAMATURG_MODEL` | प्रदाता-विशिष्ट | `qwen2.5:7b` (`ollama`), `gemini-4-neon` (`neon`), या `qwen2.5:14b` (`colab`); `:cloud` टैग `ollama` पर निषिद्ध |
| `SENSOR_DRAMATURG_EMBEDDER` | `auto` | `auto` \| `npu` (`127.0.0.1:11491`) \| `ollama` (`:11434`) \| `neon` (`gemini-embedding-2`) \| `none` |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | सेट नहीं | गूगल जेमिनी एपीआई कुंजी का उपयोग केवल तभी किया जाता है जब `neon` प्रदाता या एम्बेडर को स्पष्ट रूप से चुना जाता है |
| `SENSOR_DRAMATURG_GEMINI_STORE` | `false` | `true` को सक्षम करने के लिए कि गूगल इंटरैक्शन को सर्वर-साइड पर संग्रहीत किया जाए (डिफ़ॉल्ट रूप से स्टेटलेस `false`) |
| `SENSOR_DRAMATURG_DECISIONS` | `on` | `off` को सेट करें ताकि 0-आउटपुट-टोकन जेमिनी निर्णय एपीआई (`gemini-decision-1`) बीडब्ल्यूएस और 4डी कैनन अंशांकन को अक्षम किया जा सके |
| `SENSOR_DRAMATURG_COLAB_GPU` | `L4,T4` | गूगल कोलाब जीपीयू फॉलबैक श्रृंखला (`capCu` `3.0` के माध्यम से `SENSOR_DRAMATURG_COLAB_CAP_CU`, `wallMs` `30m`) |
| `SENSOR_DRAMATURG_WORKSPACE` | सेट नहीं | `.dramaturg-nexus/nexus.sqlite` के लिए डिफ़ॉल्ट सीमित कार्यक्षेत्र निर्देशिका (`--workspace` द्वारा ओवरराइड) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | स्थानीय लूपबैक ओलामा एंडपॉइंट (`ollama.com` हमेशा निषिद्ध) |

---

## सुरक्षा और खतरा मॉडल

- **शून्य-हैक स्थानीय डिफ़ॉल्ट:** डिफ़ॉल्ट रूप से `deterministic` (`openWorldHint: false`, `0` सॉकेट) का उपयोग करता है। क्लाउड प्रदाता (`neon`, `colab`) स्पष्ट रूप से सहमति के बिना इसे सक्रिय नहीं करते हैं और किसी भी सॉकेट के खुलने से पहले रैखिक $O(N)$ आउटबाउंड गोपनीयता गेट से गुजरते हैं।
- **कार्यक्षेत्र प्रतिबंध और C3 अपरिवर्तन:** `.storyboard.json` प्रोजेक्ट पैक्स को कभी भी संशोधित नहीं किया जाता है; `.dramaturg-nexus/nexus.sqlite` (`PRAGMA trusted_schema = OFF`) को `fs.realpathSync` के माध्यम से `--workspace` के अंदर सख्ती से सीमित किया जाता है (लिखने के लिए `--allow-write` आवश्यक है)।
- **आपूर्ति श्रृंखला और वीईएक्स:** GitHub एक्शन ओआईडीसी विश्वसनीय प्रकाशन के माध्यम से प्रकाशित किया जाता है, जिसमें सिग्स्टोर एसएलएसए v1 उत्पत्ति, CycloneDX एसबीओएम (`sensor-dramaturg.cdx.json`), `SHA256SUMS.txt` और OpenVEX (`vex/openvex.json`) शामिल हैं। [`SECURITY.md`](SECURITY.md) और [`SUPPORT.md`](SUPPORT.md) देखें।

---

## विकास

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage (>=80% branch, >=90% stmt)
npm run sbom          # generate CycloneDX SBOM (sensor-dramaturg.cdx.json)
npm pack --dry-run    # inspect published tarball surface
```

## लाइसेंस

एमआईटी — <a href="https://mcp-tool-shop.github.io/">एमसीपी टूल शॉप</a> द्वारा निर्मित।
