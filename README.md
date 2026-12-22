# ArboTTS Web Demo (`arbotts-demo`)

Static web showcase and browser studio for [ArboTTS](https://github.com/ARBO-TEAM/arboTTS), hosted at [arbo-team.github.io/arbotts-demo](https://arbo-team.github.io/arbotts-demo/).

The site has two parts:

1. **ArboTTS v3.0 and v3.1 A/B showcase.** Side-by-side 22.05 kHz WAV comparisons of the commercial Apache-2.0 FP32 voices (Nina v3.0 and Omar v3.1, 60.57 MB each) against legacy v2 models (Nina v2.6 and Omar v2.7, CC BY-NC-SA 4.0).
2. **Paradee-8M WebAssembly Studio.** Client-side bilingual Indonesian and English synthesis and local voice cloning running `models/arbo_paradee_8m.onnx` (8.62 MB INT8 ONNX at 24 kHz) in the browser via `onnxruntime-web` SIMD with IndexedDB caching. No server or API key is required, and user audio never leaves the device.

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

## Paradee-8M WebAssembly Studio

The interactive `#studio` section runs locally in the browser:

- **Model.** `models/arbo_paradee_8m.onnx` (8.62 MB INT8 ONNX, 24 kHz 32-bit float output) cached in IndexedDB (`ArboTTS_Cache_v3`).
- **Bilingual G2P.** Client-side Indonesian syllabification and pepet/taling rules (`g2p.js`) plus English IPA lexicon and fallback (`en_dict.js`).
- **Studio personas.** Five preset DSP voices (Arbo, Bimo, Dimas, Danu, and Bayu) processed in `dsp.js` and encoded to 16-bit PCM WAV in `wav.js`.
- **Local voice cloning.** Analyzes an uploaded 5 to 15 second reference recording with Web Audio API in browser memory without uploading files.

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
