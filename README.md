# ArboTTS Web Demo (`arbotts-demo`)

Static browser studio and A/B showcase for [ArboTTS](https://github.com/ARBO-TEAM/arboTTS), hosted at [arbo-team.github.io/arbotts-demo](https://arbo-team.github.io/arbotts-demo/).

The site has two active parts:

1. **Arbo Nano WebAssembly Studio v3.3.0 (Sam v3 compressed `.pdn` v1 trio, native 24 kHz mono, GPL-free).** Client-side bilingual Indonesian and English streaming synthesis with a 3-tier selector in the Studio panel (`Tiny` `0.64 MB`, `Nano` `1.50 MB` default, `Plus` `2.69 MB` br11). Powered by `arbo_wasm` `i16` SIMD (`70.0 kB` br11, `6.4x` to `6.9x` faster with frame-chunked `synthesizeStream`) and MIT-licensed `arbo-g2p` JS (`27.9 kB` br11, zero `espeak-ng`, UMKM acronym tables synced). Cold model + engine + G2P payloads are **`0.74 MB`** (`Tiny`), **`1.60 MB`** (`Nano`), and **`2.79 MB`** (`Plus`) br11, with only the selected tier downloaded and cached in IndexedDB (`ArboTTS_Cache_v6`). No server, CDN runtime, or API key is required, and audio stays on the device.
2. **ArboTTS v3 Commercial-Clean A/B Showcase (22.05 kHz, Apache-2.0).** Side-by-side WAV comparisons for Nina v3.0 and Omar v3.1 FP32 (`60.57 MB` / `63,516,051 B`, `23.66M` params, CC0 base `lj-med_1000.ckpt` + Apache-2.0 bilingual corpora) paired against legacy v2.6 / v2.7 clips.

## Primary benchmark (`ARBO-TTS-Bench-ID`)

All active neural models below were evaluated on `120/120` utterances of [ARBO-TTS-Bench-ID](https://github.com/ARBO-TEAM/arbo-tts-bench-id) with the same **`faster-whisper large-v3-turbo`** ASR scorer and SpeechMOS **`utmos22_strong`**:

| Model | Size / Format | Sample Rate / Runtime | UTMOS | WER | CER | TTFA | Speed |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Nina v3.0 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.652** | 6.68% | 1.35% | - | `0.034` RTF |
| **Omar v3.1 FP32** | `60.57 MB` | `22.05 kHz`, 4t CPU | **3.241** | 9.13% | 1.98% | - | `0.033` RTF |
| **Arbo Nano Plus (Wave 3, `.pdn` v1)** | `2.69 MB` br11 | `24 kHz`, WASM `i16` SIMD | **3.202** | **4.34%** | **0.81%** | `35.8 ms` | **`58.8x RT`** |
| **Arbo Nano (`.pdn` v1, default)** | `1.50 MB` br11 | `24 kHz`, WASM `i16` SIMD | **2.783** | 4.82% | **0.79%** | `20.5 ms` | **`80.1x RT`** |
| **Arbo Nano Tiny (`.pdn` v1)** | `0.64 MB` br11 | `24 kHz`, WASM `i16` SIMD | **2.594** | 5.41% | 1.12% | **`7.2 ms`** | **`164.9x RT`** |

*Note:* 95% bootstrap CIs on `utmos22_strong` are `3.652 [3.610, 3.691]` (Nina v3.0) and `3.241 [3.199, 3.280]` (Omar v3.1). Both 22.05 kHz models pass `100.0%` DSP checks. Legacy `faster-whisper small` evaluations (Nina v3.0 `16.36%`, Omar v3.1 `20.53%`, v2.6 Nina `18.52%`, v2.7 Omar `24.44%`) remain documented in [arboTTS `MODEL_CARD.md`](https://github.com/ARBO-TEAM/arboTTS/blob/main/MODEL_CARD.md).

## Arbo Nano WebAssembly Studio v3.3.0 (Compressed `.pdn` v1 Trio, Native 24 kHz Mono)

| Tier | Params | `.pdn` v1 Size (Raw / br11) | Cold Stack (br11) | WASM `i16` SIMD Speed / TTFA | Bench-ID 120 (`large-v3-turbo`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Arbo Nano Plus** *(`models/sam_plus.pdn`, Wave 3)* | `4.64M` | `4,795,840 B` / **`2.69 MB`** (`2,690,439 B`) | **`2.79 MB`** | **`58.8x RT`** / `35.8 ms` | UTMOS `3.202`, WER `4.34%`, CER `0.81%` | Active in Studio |
| **Arbo Nano** *(`models/sam.pdn`, default)* | `2.26M` | `2,389,936 B` / **`1.50 MB`** (`1,496,823 B`) | **`1.60 MB`** | **`80.1x RT`** / `20.5 ms` | UTMOS `2.783`, WER `4.82%`, CER `0.79%` | Active in Studio (Default) |
| **Arbo Nano Tiny** *(`models/sam_tiny.pdn`)* | `0.88M` | `942,448 B` / **`0.64 MB`** (`636,511 B`) | **`0.74 MB`** | **`164.9x RT`** / `7.2 ms` | UTMOS `2.594`, WER `5.41%`, CER `1.12%` | Active in Studio |

- **GPL-free shared stack:** `g2p/` (`arbo_g2p.mjs` `29,072 B`, `arbo_g2p_data.json` `71,084 B` raw / `20,731 B` br11, `tokenizer.json` `2,190 B`; **`27.9 kB` br11 / `27,894 B`**, MIT, zero `espeak-ng`) + `wasm/` (`arbo_wasm_relaxed.wasm` `227,003 B` raw / **`70.0 kB` br11** (`71,651 B`), `arbo_wasm_simd128.wasm` `227,998 B` raw / **`70.0 kB` br11** (`71,660 B`), `arbo_wasm_loader.mjs` `8,309 B`).
- **3-tier switching & caching:** Users can switch directly between `Tiny`, `Nano (Default)`, and `Plus` in the Studio panel without reloading the page. Switching stops active playback, disposes the previous WASM runtime, fetches only the selected `.pdn` if absent, and caches each tier separately in IndexedDB (`ArboTTS_Cache_v6`; purges `ArboTTS_Cache_v5`).
- **Frame-chunked streaming & progressive playback:** `arbo_wasm_loader.mjs` exports `synthesizeStream`, wired through `ArboWasmRuntime.synthesizeStream` (with automatic fallback to whole-chunk `synthesize` if unavailable). Long inputs are chunked to `T <= 512` tokens via `chunkTextForParadee`, scheduled progressively on Web Audio API for clean playback, and encoded to 16-bit PCM WAV for replay and download. Supports `AbortSignal` cancellation.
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
