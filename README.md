# ArboTTS Web Demo (`arbotts-demo`)

Static web showcase and browser studio for [ArboTTS](https://github.com/ARBO-TEAM/arboTTS), hosted at [arbo-team.github.io/arbotts-demo](https://arbo-team.github.io/arbotts-demo/).

The site has two parts:

1. **ArboTTS v3.0 and v3.1 A/B showcase.** Side-by-side 22.05 kHz WAV comparisons of the commercial Apache-2.0 FP32 voices (Nina v3.0 and Omar v3.1, 60.57 MB each) against legacy v2 models (Nina v2.6 and Omar v2.7, CC BY-NC-SA 4.0).
2. **Arbo Nano WebAssembly Studio (Sam, 24 kHz, Bebas GPL).** Client-side bilingual Indonesian and English synthesis and local voice cloning running `models/sam.pdn` (`2.42 MB` br11 / `2,418,668 B`, native 24 kHz mono) in the browser via custom `arbo_wasm` (`52.0 kB` br11 relaxed-simd / `52.1 kB` br11 simd128) and MIT-licensed `arbo-g2p` JS (`19.7 kB` br11 / `19,680 B`, `1,080/1,080` parity test, zero `espeak-ng`). Cold model + engine + G2P payload is **`2.49 MB` br11** (`2,491,623 B`). No server, CDN runtime, or API key is required, and user audio never leaves the device.

## ArboTTS v3.0 and v3.1 benchmark summary

Results on [ARBO-TTS-Bench-ID](https://github.com/ARBO-TEAM/arbo-tts-bench-id) (`120/120` utterances). Both v3 voices ship standard FP32 (`60.57 MB`) ONNX weights under Apache-2.0.

| Model | File | Size | License | UTMOS | WER Best | CER Best | DSP Pass | Anomaly | RTF |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nina v3.0 FP32 | `arbotts_v3_nina_fp32.onnx` | 60.57 MB | Apache-2.0 | 3.652 | 16.36% | 3.81% | 100% | 0% | 0.034 |
| Omar v3.1 FP32 | `arbotts_v3_omar_fp32.onnx` | 60.57 MB | Apache-2.0 | 3.241 | 20.53% | 5.15% | 100% | 0% | 0.033 |
| Legacy Nina v2.6 FP32 | `id_ID-nina-medium.onnx` | 60.57 MB | CC BY-NC-SA 4.0 | 3.373 | 18.52% | 4.68% | - | - | - |
| Legacy Omar v2.7 FP32 | `id_ID-omar-medium.onnx` | 60.57 MB | CC BY-NC-SA 4.0 | 3.019 | 24.44% | 6.40% | - | - | - |

### A/B audio samples

The `samples/` directory holds 12 raw 22.05 kHz WAV clips across three test prompts (commercial greeting, ID-EN technical code-switching, and Rupiah/percentage/WIB normalization):

- Nina v3.0 vs v2.6: `samples/nina_v3_sample01.wav` through `samples/nina_v3_sample03.wav` paired with `samples/nina_v2_sample01.wav` through `samples/nina_v2_sample03.wav`.
- Omar v3.1 vs v2.7: `samples/omar_v3_sample01.wav` through `samples/omar_v3_sample03.wav` paired with `samples/omar_v2_sample01.wav` through `samples/omar_v2_sample03.wav`.

## Arbo Nano WebAssembly Studio (Sam, Native 24 kHz Mono)

The interactive `#studio` section runs locally in the browser with a GPL-free stack (`arbo-g2p` + `arbo_wasm` + `sam.pdn`):

| Tier | Params | ONNX Size | `.pdn` v1 Size (Raw / br11) | Speed | `ARBO-TTS-Bench-ID` (120 utts, Whisper large-v3-turbo) | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **Arbo Nano Plus** (Sam, Stage 2A v1 MP-INT8) | 7.33M | 8.09 MB (`paradee_sam_2a_mp_int8.onnx`) | 8.08 MB raw / **7.35 MB br11** | **41.0x RT** (`RTF 0.0244`, 1-thread CPU ORT) | UTMOS **2.841**, WER **4.12%**, CER **0.76%**, DSP Pass **100.0%** (120/120) | Ready |
| **Arbo Nano** (Sam, Stage 2B step 12,000 MP-INT8) | 2.24M | 2.71 MB (`arbo_nano_sam_2b_int8.onnx` / local: `arbo_nano_sam_2b_12k_int8.onnx`) | 2.64 MB raw / **2.42 MB br11** (`2,644,640 B` / `2,418,668 B`, `models/sam.pdn`) | **49.4x RT** (`RTF 0.0202`, 1-thread CPU ORT) / **8.97x RT** (Node v24 1-thread WASM relaxed-simd, 8.15s in 909.1 ms) | UTMOS **2.317**, WER **5.05%**, CER **0.84%**, DSP Pass **100.0%** (120/120) | Active in Studio |
| **Arbo Nano Tiny** (Stage 2C) | TBD | TBD | `< 1 MB` br11 target | TBD | TBD | Coming Soon |

- **GPL-free browser stack.** `g2p/` (`arbo_g2p.mjs`, `arbo_g2p_data.json`, `tokenizer.json`; `19.7 kB` br11 / `19,680 B`, `1,080/1,080` parity test, zero `espeak-ng`) + `wasm/` (`arbo_wasm_relaxed.wasm` `52.0 kB` br11 / `arbo_wasm_simd128.wasm` `52.1 kB` br11, `arbo_wasm_loader.mjs`) + `models/sam.pdn` (`2.42 MB` br11 / `2,418,668 B`) = **`2.49 MB` br11** (`2,491,623 B`) cold model + engine + G2P payload, cached in IndexedDB (`ArboTTS_Cache_v4`).
- **Streaming & cancellation.** `arbo_runtime.js` chunks long inputs to `T <= 512` tokens via `chunkTextForParadee`, stitches chunks cleanly in `synthesizeStream`, and supports `AbortSignal` cancellation.
- **Studio personas.** Five preset DSP voices (Arbo, Bimo, Dimas, Danu, and Bayu) processed in `dsp.js` and encoded to 16-bit PCM WAV in `wav.js`.
- **Local voice cloning.** Analyzes an uploaded 5 to 15 second reference recording with Web Audio API in browser memory without uploading files.
- **Provenance.** Apache-2.0 provenance credit to `Paradee-8M v1.1` and `Ekam/Libra-TTS`; `arboTTS` and `arbo-g2p` code are MIT-licensed.
- **Legacy fallback.** `models/arbo_paradee_8m.onnx` and `models/vocab.json` remain in place locally for optional fallback (`RUNTIME_BACKEND = "ort"`).

## Run locally

Serve the directory with any static HTTP server:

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

## Links

- Main repository: [ARBO-TEAM/arboTTS](https://github.com/ARBO-TEAM/arboTTS)
- Releases: [Omar v3.1.0](https://github.com/ARBO-TEAM/arboTTS/releases/tag/v3.1.0) and [Nina v3.0.0](https://github.com/ARBO-TEAM/arboTTS/releases/tag/v3.0.0)
- Hugging Face models: [arbo-team/arbotts-omar-v3](https://huggingface.co/arbo-team/arbotts-omar-v3), [arbo-team/arbotts-nina-v3](https://huggingface.co/arbo-team/arbotts-nina-v3), and [arbo-team](https://huggingface.co/arbo-team)
- Benchmark suite: [ARBO-TEAM/arbo-tts-bench-id](https://github.com/ARBO-TEAM/arbo-tts-bench-id)
