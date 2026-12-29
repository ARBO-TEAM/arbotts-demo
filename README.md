# ArboTTS Web Demo (`arbotts-demo`)

Static browser studio and A/B showcase for [ArboTTS](https://github.com/ARBO-TEAM/arboTTS), hosted at [arbo-team.github.io/arbotts-demo](https://arbo-team.github.io/arbotts-demo/).

The site has two active parts:

1. **Arbo Nano WebAssembly Studio (Sam v3 End-to-End trio, native 24 kHz mono, GPL-free).** Client-side bilingual Indonesian and English synthesis with a 3-tier selector in the Studio panel (`Tiny` `0.97 MB`, `Nano` `2.41 MB` default, `Plus` `4.78 MB` br11). Powered by `arbo_wasm` (`53.5 kB` br11) and MIT-licensed `arbo-g2p` JS (`27.9 kB` br11, zero `espeak-ng`, UMKM acronym tables synced). Cold model + engine + G2P payloads are **`1.05 MB`** (`Tiny`), **`2.49 MB`** (`Nano`), and **`4.86 MB`** (`Plus`) br11, with only the selected tier downloaded and cached in IndexedDB (`ArboTTS_Cache_v5`). No server, CDN runtime, or API key is required, and audio stays on the device.
2. **ArboTTS v3 Commercial-Clean A/B Showcase (22.05 kHz, Apache-2.0).** Side-by-side WAV comparisons for Nina v3.0 and Omar v3.1 FP32 (`60.57 MB` / `63,516,051 B`, `23.66M` params, CC0 base `lj-med_1000.ckpt` + Apache-2.0 bilingual corpora) paired against legacy v2.6 / v2.7 clips.

## Primary benchmark (`ARBO-TTS-Bench-ID`)

All active neural models below were evaluated on `120/120` utterances of [ARBO-TTS-Bench-ID](https://github.com/ARBO-TEAM/arbo-tts-bench-id) with the same **`faster-whisper large-v3-turbo`** ASR scorer and SpeechMOS **`utmos22_strong`**:

| Model | Size / Format | Sample Rate / Threads | UTMOS | WER | CER | DSP Pass | RTF (CPU) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Nina v3.0 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.652** | 6.68% | 1.35% | **100.0%** | 0.034 |
| **Omar v3.1 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.241** | 9.13% | 1.98% | **100.0%** | 0.033 |
| **Arbo Nano Plus (2A E2E s10k) INT8** | `4.78 MB` br11 / `4.48 MB` ONNX br11 | `24 kHz`, 1t CPU | **3.097** | **4.28%** | **0.87%** | **100.0%** | 0.023 (`43.3x RT`) |
| **Arbo Nano (2B E2E s8k) INT8** | `2.41 MB` br11 / `2.21 MB` ONNX br11 | `24 kHz`, 1t CPU | **2.774** | **4.31%** | **0.80%** | **100.0%** | 0.020 (`50.3x RT`) |
| **Arbo Nano Tiny (2C E2E s6k) INT8** | `0.97 MB` br11 / `0.90 MB` ONNX br11 | `24 kHz`, 1t CPU | **2.610** | 5.17% | 0.98% | **100.0%** | **0.016** (`61.0x RT`) |

*Note:* 95% bootstrap CIs on `utmos22_strong` are `3.652 [3.610, 3.691]` (Nina v3.0) and `3.241 [3.199, 3.280]` (Omar v3.1). Legacy `faster-whisper small` evaluations (Nina v3.0 `16.36%`, Omar v3.1 `20.53%`, v2.6 Nina `18.52%`, v2.7 Omar `24.44%`) remain documented in [arboTTS `MODEL_CARD.md`](https://github.com/ARBO-TEAM/arboTTS/blob/main/MODEL_CARD.md).

## Arbo Nano WebAssembly Studio (Sam v3 End-to-End Trio, Native 24 kHz Mono)

| Tier | Params | `.pdn` v1 Size (Raw / br11) | ONNX br11 | Cold Stack (br11) | Speed (CPU / WASM `relaxed-simd`) | Bench-ID 120 (`large-v3-turbo`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Arbo Nano Plus** *(`models/sam_plus.pdn`, 2A E2E s10k)* | `4.64M` | `5,256,048 B` / **`4.78 MB`** (`4,775,055 B`) | `4.48 MB` | **`4.86 MB`** | **`43.3x RT`** CPU / **`9.62x RT`** WASM | UTMOS `3.097`, WER `4.28%`, CER `0.87%` | Active in Studio |
| **Arbo Nano** *(`models/sam.pdn`, 2B E2E s8k, default)* | `2.26M` (`2.24M` `.pdn`) | `2,642,048 B` / **`2.41 MB`** (`2,406,538 B`) | `2.21 MB` | **`2.49 MB`** | **`50.3x RT`** CPU / **`12.61x RT`** WASM | UTMOS `2.774`, WER `4.31%`, CER `0.80%` | Active in Studio (Default) |
| **Arbo Nano Tiny** *(`models/sam_tiny.pdn`, 2C E2E s6k)* | `0.88M` | `1,066,400 B` / **`0.97 MB`** (`967,835 B`) | `0.90 MB` | **`1.05 MB`** | **`61.0x RT`** CPU / **`23.77x RT`** WASM | UTMOS `2.610`, WER `5.17%`, CER `0.98%` | Active in Studio |

- **GPL-free shared stack:** `g2p/` (`arbo_g2p.mjs` `29,072 B`, `arbo_g2p_data.json` `71,084 B` raw / `20,750 B` br11, `tokenizer.json` `2,190 B`; **`27.9 kB` br11 / `27,913 B`**, `1,080/1,080` parity test, MIT, zero `espeak-ng`) + `wasm/` (`arbo_wasm_relaxed.wasm` `130,781 B` raw / **`53.5 kB` br11** (`53,500 B`), `arbo_wasm_simd128.wasm` `130,802 B` raw / `53,490 B` br11, `arbo_wasm_loader.mjs`).
- **3-tier switching & caching:** Users can switch directly between `Tiny`, `Nano (Default)`, and `Plus` in the Studio panel without reloading the page. Switching disposes the previous WASM runtime, fetches only the selected `.pdn` if absent, and caches each tier separately in IndexedDB (`ArboTTS_Cache_v5`; purges `ArboTTS_Cache_v4`).
- **Streaming and cancellation:** `arbo_runtime.js` chunks long inputs to `T <= 512` tokens via `chunkTextForParadee`, stitches chunks in `synthesizeStream`, and supports `AbortSignal`.
- **Studio DSP personas:** Five preset browser voices (Arbo, Bimo, Dimas, Danu, and Bayu) processed in `dsp.js` and encoded to 16-bit PCM WAV in `wav.js`.
- **Local voice cloning:** Analyzes an uploaded 5–15 second reference clip in browser memory with Web Audio API without uploading audio.
- **Provenance:** Apache-2.0 provenance credit to `Paradee-8M v1.1` and `Ekam/Libra-TTS`. `arboTTS` and `arbo-g2p` source code are MIT-licensed.

## ArboTTS v3 A/B audio samples

The `samples/` directory holds 12 raw 22.05 kHz WAV clips across three prompts (commercial greeting, ID-EN technical code-switching, and Rupiah/percentage/WIB normalization):

- Nina v3.0 (Apache-2.0) vs legacy v2.6 (`CC BY-NC-SA 4.0`): `samples/nina_v3_sample01.wav`–`03.wav` paired with `samples/nina_v2_sample01.wav`–`03.wav`.
- Omar v3.1 (Apache-2.0) vs legacy v2.7 (`CC BY-NC-SA 4.0`): `samples/omar_v3_sample01.wav`–`03.wav` paired with `samples/omar_v2_sample01.wav`–`03.wav`.

## Run locally

Serve the repository with any static HTTP server:

```bash
# Python
python -m http.server 8080

# Node.js
npx serve .

# Bun
bun x serve .
```

Open `http://localhost:8080` in a modern browser.

## Deploy to GitHub Pages

`.github/workflows/deploy.yml` publishes the static site on push to `main`. In repository **Settings > Pages**, set the source to **GitHub Actions**.

## Legacy note

Legacy Nina v2.6 and Omar v2.7 clips (`CC BY-NC-SA 4.0`, Non-Commercial) remain in `samples/` only for A/B comparison against the Apache-2.0 v3 releases. Local fallback files `models/arbo_paradee_8m.onnx` and `models/vocab.json` remain in place for optional `RUNTIME_BACKEND = "ort"` testing. For archived tiers (Standard v1, Small v1, Tiny roadmap, v2.0 personas, Kokoro ONNX, Studio Clone), see the collapsed section in [ARBO-TEAM/arboTTS](https://github.com/ARBO-TEAM/arboTTS).

## Links

- Main repository: [ARBO-TEAM/arboTTS](https://github.com/ARBO-TEAM/arboTTS)
- Releases: [Omar v3.1.0](https://github.com/ARBO-TEAM/arboTTS/releases/tag/v3.1.0) and [Nina v3.0.0](https://github.com/ARBO-TEAM/arboTTS/releases/tag/v3.0.0)
- Hugging Face models: [arbo-team/arbo-nano-sam-24k](https://huggingface.co/arbo-team/arbo-nano-sam-24k), [arbo-team/arbotts-nina-v3](https://huggingface.co/arbo-team/arbotts-nina-v3), [arbo-team/arbotts-omar-v3](https://huggingface.co/arbo-team/arbotts-omar-v3), and [arbo-team](https://huggingface.co/arbo-team)
- Benchmark suite: [ARBO-TEAM/arbo-tts-bench-id](https://github.com/ARBO-TEAM/arbo-tts-bench-id)
