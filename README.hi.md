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

साक्ष्य-आधारित लेखकों के लिए सहयोगी एमसीपी सर्वर (`io.github.mcp-tool-shop-org/sensor-dramaturg`), जो **[स्टोरीबोर्ड ओएस](https://github.com/mcp-tool-shop-org/storyboard-os)** के साथ **आरपीजी**, **मार्केटिंग**, **सिनेमैटिक** और **स्क्रीनप्ले** क्षेत्रों में उपयोग किया जा सकता है।

`sensor-dramaturg` आपके एलएलएम को एक अनुशासित नाटकीय समूह प्रदान करता है - 12 पांच-स्तरीय ऊर्ध्वाधर व्यक्तित्व, सर्वश्रेष्ठ-सबसे खराब स्केलिंग (बीडब्ल्यूएस) तुलनात्मक भिन्नता पिचिंग, 4डी स्वाद इंजन कैनन बहाव जांच, और वॉयस साउंडबोर्ड टेबल-रीड निर्देश - जबकि स्टोरीबोर्ड ओएस फीचर पास C2 (आसानी से देखे जा सकने वाले कार्ड) और फीचर पास C3 (मानवीय-नियंत्रित तुलनात्मक पैच समीक्षा) को सख्ती से बनाए रखता है।

---

## यह स्टोरीबोर्ड ओएस (`v1.8.0+`) के साथ कैसे काम करता है

1. **एक सीमित कारण शंकु का निरीक्षण करें:** `@storyboard-os/mcp` पर `storyboard_inspect_subgraph` को कॉल करें ताकि इसके पूर्ण-बोर्ड `canonicalBoardDigest` के साथ एक टोकन-कुशल $k$-हॉप विंडो बनाई जा सके।
2. **आलोचना करें, पिच करें, कैनन का ऑडिट करें, या टेबल-रीड करें:** उस `subgraph` को `@mcptoolshop/sensor-dramaturg` (`dramaturg_critique_subgraph`, `dramaturg_pitch_variants`, `dramaturg_canon_check`, `dramaturg_table_read`) में पास करें।
3. **ब्राउज़र में साइड-बाय-साइड समीक्षा करें:** लौटाए गए `patchProposal` को 1:1 में `storyboard_propose_patch` (`@storyboard-os/mcp`) में फीड करें। स्टोरीबोर्ड ओएस नियतात्मक 8px-स्नैप्ड डीएजी निर्देशांक को हाइड्रेट करता है और कतारबद्ध `.storyboard-patch.json` को `PatchReviewDrawer` में `"Link Folder"` के माध्यम से लाइव प्रदर्शित करता है - शून्य प्रत्यक्ष पैक परिवर्तन।

---

## विशेषताएं

- **12 पांच-स्तरीय ऊर्ध्वाधर व्यक्तित्व (`dramaturg-voice/v1.0` — `Psyche`, `Theme`, `Rhetoric`, `Delivery`, `Stance`):**
- **आरपीजी:** `quest-architect` (शाखाकरण एजेंसी और विफल-आगे की बाधाएं), `grimdark-lorekeeper` (गुट की कमी और दुनिया की लागत), `reactive-psychologist` (साथी की स्मृति और नैतिक घर्षण)
- **मार्केटिंग:** `skeptical-cmo` (प्रचार से पहले प्रमाण और दावा स्वच्छता), `launch-marshal` (आगे-डीएजी महत्वपूर्ण पथ और गेट स्वामित्व), `direct-response-chief` (हुक-टू-सीटीए घर्षण को हटाना)
- **सिनेमैटिक:** `previs-producer` (कवरेज अर्थव्यवस्था और उत्पादन जोखिम), `auteur-dp` (आंख की रेखा ज्यामिति, लेंस व्याकरण और दृश्य संक्रमण), `trailer-cutter` (कोल्ड-ओपन वृद्धि और बटन कट)
- **स्क्रीनप्ले:** `showrunner-doctor` (अंक मोड़, बी-कहानी टकराव और संरचनात्मक प्रणोदन), `dialogue-punchup` (उप-पाठ तेज करना और रणनीति परिवर्तन), `table-read-director` (सांस की गति, दोहरी संवाद और मुखर विपरीत)
- **4-संकेत `ToolAnnotations` (`openWorldHint: false`, `destructiveHint: false`) के साथ 8 C3-सुरक्षित एमसीपी उपकरण:**
- प्रत्येक उद्धरण को सर्वर पर `subgraph.frames` / `subgraph.connections` के विरुद्ध हटा दिया जाता है; `dramaturg_pitch_variants` नए बनाए गए फ्रेम और कनेक्शन आईडी को क्रमिक रूप से प्रत्येक भिन्नता (`introduced_in_variant`) के लिए ट्रैक करता है, जिसमें शून्य क्रॉस-भिन्नता आईडी रिसाव होता है।
- **सर्वश्रेष्ठ-सबसे खराब स्केलिंग (बीडब्ल्यूएस) तुलनात्मक रैंकिंग:** संचालन-प्रकार जैकार्ड विचलन, लक्ष्य-फ्रेम विचलन, टोपोलॉजी डेल्टा और व्यक्तित्व स्थिति ऑर्थोगोनलिटी में `2..4` संरचनात्मक विकल्पों को स्कोर करता है।
- **4डी स्वाद इंजन कैनन बहाव स्कोरिंग:** `doctrineAlignment`, `continuityCoherence`, `voiceDistinctiveness` और `thematicPayoff` का मूल्यांकन एक हार्मोनिक सबसे कमजोर-आयाम दंड (`pass | warn | block`) के साथ करता है।
- **वॉयस साउंडबोर्ड टेबल-रीड निर्देश:** `ComedicVoiceDirectiveV2` (पारस्परिक कोकोरो `speed` ↔ पाइपर वीआईटीएस `length_scale`, `[0.35, 0.78]` वीआईटीएस स्पष्टता क्लैंप, मंदारिन `zf_`/`zm_` शून्य-पिच-शिफ्ट टोनल सुरक्षा), `MusicalVoiceDirective` और ड्रॉप-इन `cast` + `dialogueScript` को `@mcptoolshop/voice-soundboard-mcp` के लिए उत्सर्जित करता है।
- **शून्य-क्लाउड-खर्च स्थानीय अनुमान:** बॉक्स से बाहर नियतात्मक रूप से चलता है (`$0.00`, शून्य नेटवर्क कॉल) या एक स्थानीय लूपबैक ओलामा डेमॉन (`SENSOR_DRAMATURG_PROVIDER=ollama`) के विरुद्ध; मीटर किए गए `:cloud` टैग और `ollama.com` होस्ट को कठोर रूप से अवरुद्ध किया जाता है (`CLOUD_ENDPOINT_FORBIDDEN`)।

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
      "args": ["-y", "@mcptoolshop/sensor-dramaturg"],
      "env": {
        "SENSOR_DRAMATURG_PROVIDER": "deterministic"
      }
    }
  }
}
```

या `storyboard`, `dramaturg`, `world`, `voice` और `humor` को बंडल करने वाले एक प्रगतिशील **टूल कम्पास (`v2.6.0+`)** गेटवे कॉन्फ़िगरेशन उत्पन्न करें:

```bash
npx -y @storyboard-os/sidecar compass --mode creative-worlds --client claude-desktop
```

### स्थानीय लूपबैक ओलामा (`$0.00` जीपीयू/सीपीयू अनुमान) सक्षम करें

```bash
ollama pull qwen2.5:7b
SENSOR_DRAMATURG_PROVIDER=ollama SENSOR_DRAMATURG_MODEL=qwen2.5:7b npx -y @mcptoolshop/sensor-dramaturg
```

---

## एमसीपी उपकरण संदर्भ (8 उपकरण)

| उपकरण | केवल-पढ़ने योग्य | आइडेंमपोटेंट | उद्देश्य |
|---|:---:|:---:|---|
| `dramaturg_mode_set` | `false` | `true` | सक्रिय ऊर्ध्वाधर (`rpg`, `marketing`, `cinematic`, `screenplay`), एन्सेम्बल व्यक्तित्व (`1..4`), `autonomyLevel` (`0..3`) और कैनन बंडल सेट करें |
| `dramaturg_mode_get` | `true` | `true` | सक्रिय सत्र कॉन्फ़िगरेशन, चयनित व्यक्तित्व और स्थानीय अनुमान प्रदाता स्थिति का निरीक्षण करें |
| `dramaturg_critique_subgraph` | `true` | `true` | सर्वर-साइड उद्धरण सत्यापन के साथ `InspectedSubgraph` पर बहु-व्यक्तित्व नैदानिक ​​नोट चलाएं |
| `dramaturg_pitch_variants` | `true` | `false` | `2..4` बीडब्ल्यूएस-रैंक किए गए तुलनात्मक `StoryboardPatchProposal` विविधताओं को पिच करें (स्टोरीबोर्ड ओएस डीएजी ऑटो-लेआउट के लिए `position`/`size` को छोड़ दें) |
| `dramaturg_punch_up_inspector` | `true` | `false` | गहरे `content.*` इंस्पेक्टर फ़ील्ड को समृद्ध करें (`update_frame_content`) जबकि C2 कार्ड `title` (`<=80`) और `summary` (`<=140`) को आसानी से देखे जा सकने योग्य रखें |
| `dramaturg_motif_track` | `true` | `true` | सेटअप → इको → पेऑफ प्रक्षेपवक्रों का ऑडिट करें ताकि फ्रेम में लटकते सेटअप और बिना पुरस्कार वाले पेऑफ को उजागर किया जा सके |
| `dramaturg_canon_check` | `true` | `true` | सिद्धांत कीवर्ड, प्रतिबंधित ट्रॉप्स और आवश्यक शब्दावली के विरुद्ध 4डी स्वाद इंजन कैनन सामंजस्य को स्कोर करें |
| `dramaturg_table_read` | `true` | `true` | वॉयस साउंडबोर्ड `ComedicVoiceDirectiveV2`, `MusicalVoiceDirective`, `cast` और `dialogueScript` संकेतों को उत्पन्न करें |

---

## पर्यावरण चर

| चर | डिफ़ॉल्ट | विवरण |
|---|---|---|
| `SENSOR_DRAMATURG_PROVIDER` | `deterministic` | `deterministic` (शून्य-आईओ नियम सिंथेसाइज़र) या `ollama` (स्वचालित नियतात्मक फ़ॉलबैक के साथ स्थानीय लूपबैक डेमॉन) |
| `SENSOR_DRAMATURG_MODEL` | `qwen2.5:7b` | स्थानीय ओलामा मॉडल टैग (जिसमें `:cloud` या `-cloud` शामिल हैं, उन्हें अस्वीकार कर दिया जाता है) |
| `SENSOR_DRAMATURG_OLLAMA_HOST` | `http://127.0.0.1:11434` | स्थानीय ओलामा एंडपॉइंट (`127.0.0.1`, `localhost`, `[::1]` तक सीमित, जब तक कि `SENSOR_DRAMATURG_ALLOW_LAN=true` न हो) |
| `SENSOR_DRAMATURG_ALLOW_LAN` | `false` | निजी एलएएन ओलामा होस्ट (`ollama.com` अभी भी निषिद्ध है) की अनुमति देने के लिए `true` सेट करें |

---

## सुरक्षा और खतरा मॉडल

- **स्पर्श किया गया डेटा:** केवल इन-मेमोरी JSON टूल तर्क (`InspectedSubgraph`, कैनन स्ट्रिंग और सत्र व्यक्तित्व सेटिंग्स) जो `stdio` JSON-RPC (`>= Node.js 22.13.0`) पर प्राप्त होते हैं।
- **स्पर्श नहीं किया गया डेटा:** डिस्क पर शून्य `.storyboard.json` प्रोजेक्ट पैक रीड या राइट, शून्य पर्यावरण गुप्त संग्रह, शून्य ब्राउज़र/कुकी एक्सेस और शून्य बाहरी क्लाउड एपीआई कॉल।
- **कोई टेलीमेट्री नहीं:** `@mcptoolshop/sensor-dramaturg` शून्य टेलीमेट्री, एनालिटिक्स या क्रैश-रिपोर्टिंग बीकन उत्सर्जित करता है।
- **सुरक्षा और नियंत्रण:** 6-चरण एनएफकेसी/होमोग्लिफ/नियंत्रण-चर पाठ सुरक्षा तल, सर्वर-साइड भ्रमित-आईडी स्ट्रिपिंग, C2 एकल-पंक्ति लंबाई क्लैंपिंग और C3 मानव-नियंत्रित पैच प्रस्ताव। पूर्ण आश्वासन सीमाओं और भेद्यता रिपोर्टिंग के लिए [`SECURITY.md`](SECURITY.md) देखें।

---

## विकास

```bash
npm install
npm run verify        # tsc --noEmit + build + check:version-sync + Vitest V8 coverage
npm pack --dry-run    # inspect published tarball surface
```

## लाइसेंस

एमआईटी - <a href="https://mcp-tool-shop.github.io/">एमसीपी टूल शॉप</a> द्वारा निर्मित।
