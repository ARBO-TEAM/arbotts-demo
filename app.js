import { encodeWav } from "./wav.js";
import { SPEAKERS, applyAcousticDsp, analyzeReferenceAudio, peakNormalize } from "./dsp.js";

// DOM Elements - Studio Tab
const tabNavStudio = document.getElementById("tab-nav-studio");
const tabNavClone = document.getElementById("tab-nav-clone");
const tabStudio = document.getElementById("tab-studio");
const tabClone = document.getElementById("tab-clone");

const textInput = document.getElementById("text-input");
const btnSynthesize = document.getElementById("btn-synthesize");
const speakerCards = document.querySelectorAll(".speaker-card");
const speedRange = document.getElementById("speed-range");
const speedVal = document.getElementById("speed-val");
const btnLangId = document.getElementById("btn-lang-id");
const btnLangEn = document.getElementById("btn-lang-en");
const presetBtns = document.querySelectorAll(".preset-btn");
const modelTierBtns = document.querySelectorAll(".model-tier-btn");
const activeTierSummary = document.getElementById("active-tier-summary");

// DOM Elements - Voice Cloning Tab
const cloneDropzone = document.getElementById("clone-dropzone");
const cloneFileInput = document.getElementById("clone-file-input");
const cloneFilename = document.getElementById("clone-filename");
const cloneAnalysis = document.getElementById("clone-analysis");
const cloneRefPlayer = document.getElementById("clone-ref-player");
const refDuration = document.getElementById("ref-duration");
const refSr = document.getElementById("ref-sr");
const refF0 = document.getElementById("ref-f0");
const refSpeaker = document.getElementById("ref-speaker");
const refSemitones = document.getElementById("ref-semitones");
const cloneTargetInput = document.getElementById("clone-target-input");
const btnCloneLangId = document.getElementById("btn-clone-lang-id");
const btnCloneLangEn = document.getElementById("btn-clone-lang-en");
const cloneSpeedRange = document.getElementById("clone-speed-range");
const cloneSpeedVal = document.getElementById("clone-speed-val");
const btnCloneSynthesize = document.getElementById("btn-clone-synthesize");

// DOM Elements - Output & Status
const statusCard = document.getElementById("status-card");
const statusText = document.getElementById("status-text");
const progressBar = document.getElementById("progress-bar");
const outputSection = document.getElementById("output-section");
const audioPlayer = document.getElementById("audio-player");
const btnDownload = document.getElementById("btn-download");
const statPersona = document.getElementById("stat-persona");
const statLatency = document.getElementById("stat-latency");
const statDuration = document.getElementById("stat-duration");
const statRtf = document.getElementById("stat-rtf");
const statPhonemes = document.getElementById("stat-phonemes");

// State
let ortSession = null;
let arboRuntime = null;
let arboG2p = null;
let arboVoice = null;
let arboShared = null;
let selectedVoiceId = "sam";
let activeLoadSeq = 0;
let statusHideTimer = null;
let abortRunner = null;
let legacyG2pFn = null;
let modelConfig = null;
let currentBlobUrl = null;
let selectedSpeaker = "arbo";
let currentLang = "id";
let cloneLang = "id";
let cloneAnalysisResult = null;
let audioContext = null;
let activeStreamStop = null;

// Backend selection: "wasm" (default, GPL-free arbo_wasm + arbo-g2p) | "ort" (legacy fallback)
const RUNTIME_BACKEND = "wasm";

// IndexedDB Caching Constants (aligned with ArboWasmRuntime cache version)
const DB_NAME = "ArboTTS_Cache_v6";
const STORE_NAME = "models";
const DEFAULT_MODEL_NAME = "arbo_paradee_8m.onnx";
const MODEL_URL = `models/${DEFAULT_MODEL_NAME}`;
const CONFIG_URL = "models/vocab.json";

const G2P_DATA_URL = "g2p/arbo_g2p_data.json";
const G2P_TOKENIZER_URL = "g2p/tokenizer.json";
const WASM_SIMD128_URL = "wasm/arbo_wasm_simd128.wasm";
const WASM_RELAXED_URL = "wasm/arbo_wasm_relaxed.wasm";

function getAudioContext() {
  if (!audioContext) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioCtx();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
  return audioContext;
}

function openCacheDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getCachedModel(key) {
  try {
    const db = await openCacheDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    console.warn("IndexedDB unavailable:", e);
    return null;
  }
}

async function cacheModel(key, buffer) {
  try {
    const db = await openCacheDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(buffer, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) {
    console.warn("Failed caching model in IndexedDB:", e);
  }
}

async function fetchModelWithProgress(url, onProgress) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP error ${resp.status} fetching model`);
  const contentLength = resp.headers.get("Content-Length");
  const total = contentLength ? parseInt(contentLength, 10) : 9037971;

  if (!resp.body) {
    const buf = await resp.arrayBuffer();
    onProgress(total, total, 100);
    return buf;
  }

  const reader = resp.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    const pct = Math.min(100, Math.round((loaded / total) * 100));
    onProgress(loaded, total, pct);
  }

  const allChunks = new Uint8Array(loaded);
  let pos = 0;
  for (const chunk of chunks) {
    allChunks.set(chunk, pos);
    pos += chunk.length;
  }
  return allChunks.buffer;
}

function clearStatusHideTimer() {
  if (statusHideTimer) {
    clearTimeout(statusHideTimer);
    statusHideTimer = null;
  }
}

function syncTierButtons(voiceId) {
  modelTierBtns.forEach((btn) => {
    const isActive = btn.getAttribute("data-tier") === voiceId;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function stopStreamPlayback() {
  if (activeStreamStop) {
    activeStreamStop();
    activeStreamStop = null;
  }
}

function isEmptyDspRecipe(dspRecipe) {
  return !dspRecipe || Object.keys(dspRecipe).length === 0;
}

function createStreamPlayer(sampleRate, { gapSec = 0.12, gapScale = 1.0 } = {}) {
  let ctx = null;
  try {
    ctx = getAudioContext();
  } catch {
    return null;
  }
  if (!ctx || ctx.state === "closed") return null;

  const sources = [];
  const interChunkGap = Math.max(0, gapSec * gapScale);
  let nextStartTime = 0;
  let lastTextChunkIndex = -1;
  let stopped = false;
  let playedCount = 0;

  function stop() {
    if (stopped) return;
    stopped = true;
    for (const src of sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    }
    sources.length = 0;
  }

  function push(chunkAudio, meta = {}) {
    if (stopped || !chunkAudio || chunkAudio.length === 0) return false;
    try {
      const buf = ctx.createBuffer(1, chunkAudio.length, sampleRate);
      const dst = buf.getChannelData(0);
      for (let i = 0; i < chunkAudio.length; i++) {
        const s = chunkAudio[i];
        dst[i] = Number.isFinite(s) ? Math.max(-0.99, Math.min(0.99, s)) : 0;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      const chunkIdx = typeof meta.index === "number" ? meta.index : 0;
      if (playedCount === 0) {
        nextStartTime = now + 0.015;
      } else {
        if (chunkIdx > lastTextChunkIndex) {
          nextStartTime += interChunkGap;
        }
        if (nextStartTime < now) {
          nextStartTime = now + 0.005;
        }
      }

      src.start(nextStartTime);
      nextStartTime += buf.duration;
      lastTextChunkIndex = chunkIdx;
      playedCount += 1;
      sources.push(src);
      src.onended = () => {
        const idx = sources.indexOf(src);
        if (idx !== -1) sources.splice(idx, 1);
      };
      return true;
    } catch {
      stop();
      return false;
    }
  }

  return {
    push,
    stop,
    get playedCount() {
      return playedCount;
    },
  };
}

function updateActiveTierSummary(voice) {
  if (!activeTierSummary || !voice) return;
  const speedPart = voice.wasmRt ? ` · ${voice.wasmRt}` : "";
  const ttfaPart = voice.ttfaMs ? ` · TTFA ${voice.ttfaMs}` : "";
  activeTierSummary.textContent =
    `Aktif: ${voice.label} · ${voice.sizeLabel} model / ${voice.coldSizeLabel} total dingin · ${voice.paramsLabel} param${speedPart}${ttfaPart}`;
}

async function ensureWasmSharedAssets() {
  if (arboShared) return arboShared;

  const [runtimeMod, g2pMod, loaderMod, g2pDataResp, tokResp] = await Promise.all([
    import("./arbo_runtime.js"),
    import("./g2p/arbo_g2p.mjs"),
    import("./wasm/arbo_wasm_loader.mjs"),
    fetch(G2P_DATA_URL),
    fetch(G2P_TOKENIZER_URL),
  ]);
  if (!g2pDataResp.ok) throw new Error("Gagal mengunduh tabel arbo-g2p");
  if (!tokResp.ok) throw new Error("Gagal mengunduh konfigurasi tokenizer");
  const [g2pData, tokenizer] = await Promise.all([g2pDataResp.json(), tokResp.json()]);

  const capabilities = runtimeMod.detectWasmCapabilities();
  if (!capabilities.wasm || !capabilities.simd128) {
    throw new runtimeMod.UnsupportedError(
      "Browser ini tidak mendukung WebAssembly SIMD128 yang diperlukan oleh ArboTTS WASM.",
      "WASM_SIMD_UNSUPPORTED",
      capabilities
    );
  }
  const wasmBinaryUrl = capabilities.relaxedSimd ? WASM_RELAXED_URL : WASM_SIMD128_URL;
  const wasmResp = await fetch(wasmBinaryUrl);
  if (!wasmResp.ok) {
    throw new Error(`Gagal mengunduh biner WebAssembly (${wasmBinaryUrl})`);
  }
  const wasmBuffer = await wasmResp.arrayBuffer();

  arboG2p = g2pMod.initArboG2p(g2pData, tokenizer);
  abortRunner = runtimeMod.createAbortableRunner();
  arboShared = {
    ArboWasmRuntime: runtimeMod.ArboWasmRuntime,
    voicesConfig: runtimeMod.DEFAULT_VOICES_CONFIG,
    moduleFactory: loaderMod.createArboWasmModuleFactory({ wasmBuffer }),
  };
  return arboShared;
}

async function loadWasmTier(voiceId) {
  const loadSeq = ++activeLoadSeq;
  clearStatusHideTimer();

  stopStreamPlayback();
  if (abortRunner) {
    abortRunner.cancel();
  }
  if (arboRuntime) {
    arboRuntime.dispose();
    arboRuntime = null;
  }

  btnSynthesize.disabled = true;
  btnCloneSynthesize.disabled = true;
  statusCard.classList.remove("hidden");
  progressBar.style.backgroundColor = "";
  progressBar.style.width = "5%";
  syncTierButtons(voiceId);

  try {
    const shared = await ensureWasmSharedAssets();
    if (loadSeq !== activeLoadSeq) return;

    const { ArboWasmRuntime, voicesConfig, moduleFactory } = shared;
    const nextVoice = voicesConfig.voices[voiceId] || voicesConfig.voices[voicesConfig.defaultVoice];
    selectedVoiceId = nextVoice.id;
    arboVoice = nextVoice;
    syncTierButtons(nextVoice.id);
    updateActiveTierSummary(nextVoice);

    statusText.textContent = `Memuat ${nextVoice.label} (v3.3.0, ${nextVoice.sizeLabel})...`;

    const runtime = await ArboWasmRuntime.load({
      modelUrl: nextVoice.modelUrl,
      cacheKey: nextVoice.cacheKey,
      wasmUrl: WASM_SIMD128_URL,
      relaxedWasmUrl: WASM_RELAXED_URL,
      sampleRate: nextVoice.sampleRate,
      maxTokens: voicesConfig.maxTokens,
      moduleFactory,
      onProgress: ({ loaded, total, pct, stage }) => {
        if (loadSeq !== activeLoadSeq) return;
        const mbLoaded = (loaded / (1024 * 1024)).toFixed(2);
        const mbTotal = total > 0 ? (total / (1024 * 1024)).toFixed(2) : "?";
        statusText.textContent = stage === "cache"
          ? `${nextVoice.label} (v3.3.0) dimuat dari cache IndexedDB...`
          : `Mengunduh ${nextVoice.label} v3.3.0 (${stage}): ${mbLoaded} MB / ${mbTotal} MB (${pct}%)`;
        progressBar.style.width = `${Math.max(5, pct * 0.9)}%`;
      },
    });

    if (loadSeq !== activeLoadSeq) {
      runtime.dispose();
      return;
    }

    arboRuntime = runtime;
    progressBar.style.width = "100%";
    const streamBadge = runtime.hasStreaming ? " · streaming" : "";
    statusText.textContent = `Siap digunakan! (${nextVoice.label} v3.3.0 · 24 kHz · ${runtime.backendTier}${streamBadge})`;
    statusHideTimer = setTimeout(() => {
      if (loadSeq === activeLoadSeq) {
        statusCard.classList.add("hidden");
      }
      statusHideTimer = null;
    }, 1400);

    btnSynthesize.disabled = false;
    btnSynthesize.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg> <span>Sintesis Suara</span>`;
    if (cloneAnalysisResult) {
      btnCloneSynthesize.disabled = false;
    }
  } catch (err) {
    if (loadSeq !== activeLoadSeq) return;
    console.error("Init error:", err);
    statusText.textContent = `Error: ${err.message}`;
    progressBar.style.backgroundColor = "#ef4444";
  }
}

// Initialize Arbo Nano Sam v3 End-to-End WebAssembly runtime (default) or legacy ORT fallback
async function initModel() {
  try {
    clearStatusHideTimer();
    statusCard.classList.remove("hidden");
    statusText.textContent = "Memeriksa cache browser IndexedDB...";
    progressBar.style.width = "5%";

    if (RUNTIME_BACKEND === "wasm") {
      await loadWasmTier(selectedVoiceId);
      return;
    }

    // Legacy ORT fallback path
    const [{ textToParadeeTokens }, cfgResp] = await Promise.all([
      import("./g2p.js"),
      fetch(CONFIG_URL),
    ]);
    if (!cfgResp.ok) throw new Error("Gagal mengunduh konfigurasi suara");
    legacyG2pFn = textToParadeeTokens;
    modelConfig = await cfgResp.json();

    let modelBuffer = await getCachedModel(DEFAULT_MODEL_NAME);
    if (modelBuffer) {
      statusText.textContent = "Model legacy dimuat dari cache IndexedDB...";
      progressBar.style.width = "75%";
    } else {
      statusText.textContent = "Mengunduh model legacy (8.62 MB)...";
      modelBuffer = await fetchModelWithProgress(MODEL_URL, (loaded, total, pct) => {
        const mbLoaded = (loaded / (1024 * 1024)).toFixed(1);
        const mbTotal = (total / (1024 * 1024)).toFixed(1);
        statusText.textContent = `Mengunduh model: ${mbLoaded} MB / ${mbTotal} MB (${pct}%)`;
        progressBar.style.width = `${Math.max(5, pct * 0.75)}%`;
      });
      await cacheModel(DEFAULT_MODEL_NAME, modelBuffer);
    }

    statusText.textContent = "Menginisialisasi WebAssembly Engine SIMD...";
    progressBar.style.width = "85%";

    if (window.ort) {
      ort.env.wasm.numThreads = navigator.hardwareConcurrency ? Math.min(navigator.hardwareConcurrency, 4) : 2;
      ort.env.wasm.simd = true;

      const sessionOptions = {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      };

      ortSession = await ort.InferenceSession.create(modelBuffer, sessionOptions);
    } else {
      throw new Error("onnxruntime-web tidak ditemukan.");
    }

    progressBar.style.width = "100%";
    statusText.textContent = "Siap digunakan! (24 kHz SIMD Aktif)";
    setTimeout(() => {
      statusCard.classList.add("hidden");
    }, 1200);

    btnSynthesize.disabled = false;
    if (cloneAnalysisResult) {
      btnCloneSynthesize.disabled = false;
    }
  } catch (err) {
    console.error("Init error:", err);
    statusText.textContent = `Error: ${err.message}`;
    progressBar.style.backgroundColor = "#ef4444";
  }
}

// Tab Switching
tabNavStudio.addEventListener("click", () => {
  tabNavStudio.classList.add("active");
  tabNavClone.classList.remove("active");
  tabStudio.style.display = "block";
  tabClone.style.display = "none";
});

tabNavClone.addEventListener("click", () => {
  tabNavClone.classList.add("active");
  tabNavStudio.classList.remove("active");
  tabStudio.style.display = "none";
  tabClone.style.display = "block";
});

// Model Tier Selection (Sam v3 E2E trio)
modelTierBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const nextTier = btn.getAttribute("data-tier");
    if (!nextTier) return;
    if (RUNTIME_BACKEND !== "wasm") return;
    if (nextTier === selectedVoiceId && arboRuntime) return;
    selectedVoiceId = nextTier;
    loadWasmTier(nextTier);
  });
});

// Speaker Selection
speakerCards.forEach((card) => {
  card.addEventListener("click", () => {
    speakerCards.forEach((c) => c.classList.remove("active"));
    card.classList.add("active");
    selectedSpeaker = card.getAttribute("data-speaker") || "arbo";
  });
});

// Language Switcher - Studio
btnLangId.addEventListener("click", () => {
  currentLang = "id";
  btnLangId.classList.add("active");
  btnLangEn.classList.remove("active");
});

btnLangEn.addEventListener("click", () => {
  currentLang = "en";
  btnLangEn.classList.add("active");
  btnLangId.classList.remove("active");
});

// Language Switcher - Clone
btnCloneLangId.addEventListener("click", () => {
  cloneLang = "id";
  btnCloneLangId.classList.add("active");
  btnCloneLangEn.classList.remove("active");
});

btnCloneLangEn.addEventListener("click", () => {
  cloneLang = "en";
  btnCloneLangEn.classList.add("active");
  btnCloneLangId.classList.remove("active");
});

// Speed Range Sliders
speedRange.addEventListener("input", (e) => {
  speedVal.textContent = `${parseFloat(e.target.value).toFixed(2)}x`;
});

cloneSpeedRange.addEventListener("input", (e) => {
  cloneSpeedVal.textContent = `${parseFloat(e.target.value).toFixed(2)}x`;
});

// Presets
presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const text = btn.getAttribute("data-text");
    const lang = btn.getAttribute("data-lang");
    textInput.value = text;
    if (lang === "en") {
      btnLangEn.click();
    } else {
      btnLangId.click();
    }
    textInput.focus();
  });
});

// Voice Cloning File Dropzone
cloneDropzone.addEventListener("click", () => cloneFileInput.click());

cloneDropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  cloneDropzone.classList.add("dragover");
});

cloneDropzone.addEventListener("dragleave", () => {
  cloneDropzone.classList.remove("dragover");
});

cloneDropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  cloneDropzone.classList.remove("dragover");
  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    handleReferenceAudioFile(e.dataTransfer.files[0]);
  }
});

cloneFileInput.addEventListener("change", (e) => {
  if (e.target.files && e.target.files.length > 0) {
    handleReferenceAudioFile(e.target.files[0]);
  }
});

async function handleReferenceAudioFile(file) {
  try {
    cloneFilename.textContent = `Memproses: ${file.name} (${(file.size / 1024).toFixed(1)} KB)...`;

    const ctx = getAudioContext();
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    // Analyze acoustic characteristics
    cloneAnalysisResult = analyzeReferenceAudio(audioBuffer);

    // Update UI
    cloneFilename.textContent = `✅ ${file.name} (Siap Dikloning)`;
    cloneAnalysis.style.display = "block";

    refDuration.textContent = `${cloneAnalysisResult.duration.toFixed(1)} detik`;
    refSr.textContent = `${cloneAnalysisResult.sampleRate} Hz`;
    refF0.textContent = `~${cloneAnalysisResult.f0} Hz (${cloneAnalysisResult.gender === "female" ? "Wanita" : "Pria"})`;
    refSpeaker.textContent = cloneAnalysisResult.gender === "female" ? "Arbo (DSP Female)" : "Arbo (Male)";
    refSemitones.textContent = `${cloneAnalysisResult.recipe.pitch_shift_semitones > 0 ? "+" : ""}${cloneAnalysisResult.recipe.pitch_shift_semitones} st`;

    // Local playback preview
    const previewBlob = new Blob([arrayBuffer], { type: file.type || "audio/wav" });
    cloneRefPlayer.src = URL.createObjectURL(previewBlob);

    if (ortSession || arboRuntime) {
      btnCloneSynthesize.disabled = false;
    }
  } catch (err) {
    console.error("Audio decoding error:", err);
    alert(`Gagal membaca berkas audio: ${err.message}. Harap unggah berkas .wav atau .mp3 yang valid.`);
    cloneFilename.textContent = "Klik atau Tarik Berkas Audio ke Sini (WAV, MP3, M4A, OGG)";
    cloneAnalysis.style.display = "none";
    btnCloneSynthesize.disabled = true;
  }
}

// Core Synthesis Engine Function
async function runSynthesis({ text, lang, speakerKey, dspRecipe, speed, modeLabel, signal }) {
  if (!text || !text.trim()) {
    alert("Silakan masukkan teks terlebih dahulu.");
    return;
  }
  if (!arboRuntime && (!ortSession || !modelConfig || !legacyG2pFn)) {
    alert("Model neural sedang dimuat, harap tunggu sebentar.");
    return;
  }

  stopStreamPlayback();
  audioPlayer.pause();

  const startTime = performance.now();
  const sampleRate = arboRuntime ? arboRuntime.sampleRate : 24000;
  let rawAudio;
  let firstAudioMs = 0;
  let usedStreaming = false;
  let streamPlayed = false;
  let streamPlayer = null;

  if (arboRuntime && arboG2p) {
    const textChunks = arboG2p.chunkTextForParadee(text, arboRuntime.maxTokens, lang);
    const ipaParts = [];
    const idChunks = [];
    for (const chunk of textChunks) {
      const ipa = arboG2p.textToIpa(chunk, lang);
      const ids = arboG2p.textToInputIds(chunk, lang);
      if (ids.length > 0) {
        ipaParts.push(ipa);
        idChunks.push(ids);
      }
    }
    statPhonemes.textContent = ipaParts.join(" | ") || "-";

    if (idChunks.length === 0) {
      alert("Tidak ada karakter yang valid untuk disuarakan.");
      return;
    }

    const gapScale = arboVoice ? arboVoice.gapScale : 1.0;
    const leadKeepS = arboVoice ? arboVoice.leadKeepS : 0.025;
    const canLiveStream = arboRuntime.hasStreaming && isEmptyDspRecipe(dspRecipe);
    if (canLiveStream) {
      streamPlayer = createStreamPlayer(sampleRate, { gapScale });
      if (streamPlayer) {
        activeStreamStop = () => streamPlayer.stop();
      }
    }

    clearStatusHideTimer();
    statusCard.classList.remove("hidden");
    progressBar.style.backgroundColor = "";
    progressBar.style.width = "15%";
    statusText.textContent = `Mensintesis dengan ${arboVoice ? arboVoice.label : "Arbo Nano"}...`;

    let result;
    try {
      result = await arboRuntime.synthesizeStream(idChunks, {
        speed,
        gapScale,
        leadKeepS,
        signal,
        onChunk: (chunkAudio, meta) => {
          if (signal && signal.aborted) return;
          if (streamPlayer && meta.streaming) {
            streamPlayer.push(chunkAudio, meta);
          }
          const pct = Math.min(95, Math.round(15 + ((meta.index + 1) / Math.max(1, meta.total)) * 75));
          progressBar.style.width = `${pct}%`;
          if (meta.firstAudioMs > 0) {
            statusText.textContent =
              `${meta.streaming ? "Streaming" : "Memproses"} ${arboVoice ? arboVoice.label : "Arbo Nano"} · TTFA ${Math.round(meta.firstAudioMs)} ms...`;
          }
        },
      });
    } catch (err) {
      if (streamPlayer) {
        streamPlayer.stop();
        activeStreamStop = null;
      }
      throw err;
    }

    rawAudio = result.audio;
    firstAudioMs = result.firstAudioMs || 0;
    usedStreaming = Boolean(result.streaming);
    streamPlayed = Boolean(streamPlayer && streamPlayer.playedCount > 0);
  } else {
    const { ipa, inputIds, tokens } = legacyG2pFn(text, modelConfig, lang);
    statPhonemes.textContent = ipa || "-";

    if (!tokens || tokens.length === 0) {
      alert("Tidak ada karakter yang valid untuk disuarakan.");
      return;
    }

    const seqLen = inputIds.length;
    const inputIdsTensor = new ort.Tensor("int64", inputIds, [1, seqLen]);
    const speedTensor = new ort.Tensor("float32", new Float32Array([speed]), [1]);

    const feeds = {
      input_ids: inputIdsTensor,
      speed: speedTensor,
    };

    const results = await ortSession.run(feeds);
    rawAudio = results.waveform.data;
  }

  if (signal && signal.aborted) {
    if (streamPlayer) {
      streamPlayer.stop();
      activeStreamStop = null;
    }
    return;
  }
  const inferenceTimeMs = performance.now() - startTime;

  let processedAudio = await applyAcousticDsp(rawAudio, sampleRate, dspRecipe);
  processedAudio = peakNormalize(processedAudio, 0.95);

  const wavBlob = encodeWav(processedAudio, sampleRate);
  if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
  currentBlobUrl = URL.createObjectURL(wavBlob);

  outputSection.classList.remove("hidden");
  audioPlayer.src = currentBlobUrl;
  if (!streamPlayed) {
    audioPlayer.play().catch(() => {});
  }

  btnDownload.href = currentBlobUrl;
  btnDownload.download = `arbotts_${modeLabel.toLowerCase().replace(/[^a-z0-9]/g, "_")}_${Date.now()}.wav`;

  const durationSec = processedAudio.length / sampleRate;
  const rtf = durationSec > 0 ? (inferenceTimeMs / 1000) / durationSec : 0;
  const xRt = inferenceTimeMs > 0 ? durationSec / (inferenceTimeMs / 1000) : 0;

  statPersona.textContent = modeLabel;
  statLatency.textContent = usedStreaming && firstAudioMs > 0
    ? `${Math.round(inferenceTimeMs)} ms (TTFA ${Math.round(firstAudioMs)} ms)`
    : `${Math.round(inferenceTimeMs)} ms`;
  statDuration.textContent = `${durationSec.toFixed(2)} dtk`;
  statRtf.textContent = `${rtf.toFixed(3)}x (${xRt.toFixed(1)}x RT)`;

  if (arboRuntime) {
    progressBar.style.width = "100%";
    const ttfaLabel = usedStreaming && firstAudioMs > 0 ? ` · TTFA ${Math.round(firstAudioMs)} ms` : "";
    statusText.textContent = `Selesai: ${arboVoice ? arboVoice.label : "Arbo Nano"} · ${xRt.toFixed(1)}x RT${ttfaLabel}`;
    statusHideTimer = setTimeout(() => {
      statusCard.classList.add("hidden");
      statusHideTimer = null;
    }, 2200);
  }

  outputSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Studio Synthesis Action
btnSynthesize.addEventListener("click", async () => {
  const handle = abortRunner ? abortRunner.start() : null;
  btnSynthesize.disabled = true;
  btnSynthesize.innerHTML = `<span class="spinner"></span> Memproses WebAssembly...`;

  try {
    const speaker = SPEAKERS[selectedSpeaker] || SPEAKERS.arbo;
    const speed = parseFloat(speedRange.value);
    const tierTag = arboVoice ? ` · v3.3.0 ${arboVoice.shortLabel}` : "";

    await runSynthesis({
      text: textInput.value,
      lang: currentLang,
      speakerKey: selectedSpeaker,
      dspRecipe: speaker.dsp,
      speed,
      modeLabel: `${speaker.name} (${speaker.persona})${tierTag}`,
      signal: handle ? handle.signal : undefined,
    });
  } catch (err) {
    if (err && err.name === "AbortError") return;
    console.error("Synthesis error:", err);
    alert(`Terjadi kesalahan saat sintesis: ${err.message}`);
  } finally {
    if (handle) handle.finish();
    if ((!handle || !handle.signal.aborted) && (arboRuntime || ortSession)) {
      btnSynthesize.disabled = false;
      btnSynthesize.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg> <span>Sintesis Suara</span>`;
    }
  }
});

// Voice Cloning Synthesis Action
btnCloneSynthesize.addEventListener("click", async () => {
  if (!cloneAnalysisResult) {
    alert("Silakan unggah berkas audio referensi suara Anda terlebih dahulu.");
    return;
  }

  const handle = abortRunner ? abortRunner.start() : null;
  btnCloneSynthesize.disabled = true;
  btnCloneSynthesize.innerHTML = `<span class="spinner"></span> Menyesuaikan Timbre & Sintesis...`;

  try {
    const speed = parseFloat(cloneSpeedRange.value);
    const baseSpeakerKey = "arbo";
    const tierTag = arboVoice ? ` · ${arboVoice.shortLabel}` : "";

    await runSynthesis({
      text: cloneTargetInput.value,
      lang: cloneLang,
      speakerKey: baseSpeakerKey,
      dspRecipe: cloneAnalysisResult.recipe,
      speed,
      modeLabel: `Kloning Suara (${cloneAnalysisResult.gender === "female" ? "Wanita" : "Pria"}, F0: ${cloneAnalysisResult.f0}Hz)${tierTag}`,
      signal: handle ? handle.signal : undefined,
    });
  } catch (err) {
    if (err && err.name === "AbortError") return;
    console.error("Clone synthesis error:", err);
    alert(`Terjadi kesalahan saat kloning: ${err.message}`);
  } finally {
    if (handle) handle.finish();
    if ((!handle || !handle.signal.aborted) && (arboRuntime || ortSession)) {
      btnCloneSynthesize.disabled = false;
      btnCloneSynthesize.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg> <span>Mulai Kloning &amp; Sintesis Suara</span>`;
    }
  }
});

// Prevent overlap when replaying the generated WAV while a live stream is finishing
audioPlayer.addEventListener("play", stopStreamPlayback);

// Auto-start on load
window.addEventListener("DOMContentLoaded", () => {
  initModel();
});
