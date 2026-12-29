# ArboTTS Web Demo (`arbotts-demo`)

Static browser studio and A/B showcase for [ArboTTS](https://github.com/ARBO-TEAM/arboTTS), hosted at [arbo-team.github.io/arbotts-demo](https://arbo-team.github.io/arbotts-demo/).

The site has two active parts:

1. **Arbo Nano WebAssembly Studio (Sam, native 24 kHz mono, GPL-free).** Client-side bilingual Indonesian and English synthesis running `models/sam.pdn` (`2.41 MB` br11 / `2,409,897 B`) in the browser with custom `arbo_wasm` and MIT-licensed `arbo-g2p` JS (zero `espeak-ng`). Cold model + engine + G2P payload is **`2.49 MB` br11** (`2,491,090 B`). No server, CDN runtime, or API key is required, and audio stays on the device.
2. **ArboTTS v3 Commercial-Clean A/B Showcase (22.05 kHz, Apache-2.0).** Side-by-side WAV comparisons for Nina v3.0 and Omar v3.1 FP32 (`60.57 MB` / `63,516,051 B`, `23.66M` params, CC0 base `lj-med_1000.ckpt` + Apache-2.0 bilingual corpora) paired against legacy v2.6 / v2.7 clips.

## Primary benchmark (`ARBO-TTS-Bench-ID`)

All active neural models below were evaluated on `120/120` utterances of [ARBO-TTS-Bench-ID](https://github.com/ARBO-TEAM/arbo-tts-bench-id) with the same **`faster-whisper large-v3-turbo`** ASR scorer and SpeechMOS **`utmos22_strong`**:

| Model | Size / Format | Sample Rate / Threads | UTMOS | WER | CER | DSP Pass | RTF (CPU) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Nina v3.0 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.652** | 6.68% | 1.35% | **100.0%** | 0.034 |
| **Omar v3.1 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.241** | 9.13% | 1.98% | **100.0%** | 0.033 |
| **Arbo Nano Plus (v2 step 11k) MP-INT8** | `7.33 MB` br11 / `8.09 MB` ONNX | `24 kHz`, 1t CPU | **3.046** | **4.29%** | **0.80%** | **100.0%** | 0.025 |
| **Arbo Nano (2B Wave 2 step 11k) MP-INT8** | `2.41 MB` br11 / `2.71 MB` ONNX | `24 kHz`, 1t CPU | **2.478** | **4.09%** | **0.66%** | **100.0%** | **0.020** |

*Note:* 95% bootstrap CIs on `utmos22_strong` are `3.652 [3.610, 3.691]` (Nina v3.0) and `3.241 [3.199, 3.280]` (Omar v3.1). Legacy `faster-whisper small` evaluations (Nina v3.0 `16.36%`, Omar v3.1 `20.53%`, v2.6 Nina `18.52%`, v2.7 Omar `24.44%`) remain documented in [arboTTS `MODEL_CARD.md`](https://github.com/ARBO-TEAM/arboTTS/blob/main/MODEL_CARD.md).

## Arbo Nano WebAssembly Studio (Sam, Native 24 kHz Mono)

| Tier | Params | ONNX Size | `.pdn` v1 Size (Raw / br11) | Speed | Bench-ID 120 (`large-v3-turbo`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Arbo Nano Plus** *(Sam, Stage 2A v2 step 11,000 MP-INT8)* | `7.33M` | `8.09 MB` (`arbo_nano_sam_plus_int8.onnx`; local: `arbo_nano_sam_plus_w2_ws11k_int8.onnx`) | `8.08 MB` raw / **`7.33 MB` br11** (`8,084,944 B` / `7,332,110 B`) | **39.8x RT** (`RTF 0.0251`, 1t CPU ORT) | UTMOS `3.046`, WER `4.29%`, CER `0.80%`, DSP Pass `100.0%` (120/120) | Ready |
| **Arbo Nano** *(Sam, Stage 2B Wave 2 step 11,000 MP-INT8)* | `2.24M` | `2.71 MB` (`arbo_nano_sam_int8.onnx`; local: `arbo_nano_sam_2b_w2_ws11k_int8.onnx`) | `2.64 MB` raw / **`2.41 MB` br11** (`2,644,640 B` / `2,409,897 B`, `models/sam.pdn`) | **50.6x RT** (`RTF 0.0198`, 1t CPU ORT) / **11.70x RT** (Node v24 1t WASM relaxed-simd, 9.64s in 823.5 ms) | UTMOS `2.478`, WER `4.09%`, CER `0.66%`, DSP Pass `100.0%` (120/120) | Active in Studio |
| **Arbo Nano Tiny** *(Stage 2C)* | *TBD* | *TBD* | `< 1 MB` br11 target | *TBD* | *TBD* | Coming Soon |

- **GPL-free browser stack:** `g2p/` (`arbo_g2p.mjs`, `arbo_g2p_data.json`, `tokenizer.json`; `27.9 kB` br11 / `27,918 B`, **`1,080/1,080` parity test**, MIT, zero `espeak-ng`) + `wasm/` (`arbo_wasm_relaxed.wasm` `52.0 kB` br11 / `arbo_wasm_simd128.wasm` `52.1 kB` br11, `arbo_wasm_loader.mjs`) + `models/sam.pdn` (`2.41 MB` br11 / `2,409,897 B`) = **`2.49 MB` br11** (`2,491,090 B`) cold payload, cached in IndexedDB (`ArboTTS_Cache_v4`).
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
