export const CACHE_DB_NAME = "ArboTTS_Cache_v6";
export const LEGACY_CACHE_DB_NAME = "ArboTTS_Cache_v5";
const CACHE_STORE_NAME = "models";

export const DEFAULT_SAMPLE_RATE = 24000;
export const DEFAULT_MAX_TOKENS = 512;

export const DEFAULT_VOICES_CONFIG = Object.freeze({
  schemaVersion: 2,
  sampleRate: DEFAULT_SAMPLE_RATE,
  maxTokens: DEFAULT_MAX_TOKENS,
  defaultVoice: "sam",
  voices: Object.freeze({
    sam_tiny: Object.freeze({
      id: "sam_tiny",
      name: "Sam",
      tier: "tiny",
      label: "Arbo Nano Tiny",
      shortLabel: "Tiny",
      sizeLabel: "0.64 MB br11",
      coldSizeLabel: "0.74 MB br11",
      paramsLabel: "0.88M",
      utmos: "2.594",
      wer: "5.41%",
      cer: "1.12%",
      wasmRt: "164.9x RT",
      ttfaMs: "7.2 ms",
      gender: "male",
      sampleRate: DEFAULT_SAMPLE_RATE,
      modelUrl: "models/sam_tiny.pdn",
      cacheKey: "sam_v3_3_tiny:models/sam_tiny.pdn",
      gapScale: 1.0,
      leadKeepS: 0.025,
    }),
    sam: Object.freeze({
      id: "sam",
      name: "Sam",
      tier: "nano",
      label: "Arbo Nano",
      shortLabel: "Nano",
      sizeLabel: "1.50 MB br11",
      coldSizeLabel: "1.60 MB br11",
      paramsLabel: "2.26M",
      utmos: "2.783",
      wer: "4.82%",
      cer: "0.79%",
      wasmRt: "80.1x RT",
      ttfaMs: "20.5 ms",
      gender: "male",
      sampleRate: DEFAULT_SAMPLE_RATE,
      modelUrl: "models/sam.pdn",
      cacheKey: "sam_v3_3_nano:models/sam.pdn",
      gapScale: 1.0,
      leadKeepS: 0.025,
    }),
    sam_plus: Object.freeze({
      id: "sam_plus",
      name: "Sam",
      tier: "plus",
      label: "Arbo Nano Plus",
      shortLabel: "Plus",
      sizeLabel: "2.69 MB br11",
      coldSizeLabel: "2.79 MB br11",
      paramsLabel: "4.64M",
      utmos: "3.202",
      wer: "4.34%",
      cer: "0.81%",
      wasmRt: "58.8x RT",
      ttfaMs: "35.8 ms",
      gender: "male",
      sampleRate: DEFAULT_SAMPLE_RATE,
      modelUrl: "models/sam_plus.pdn",
      cacheKey: "sam_v3_3_plus:models/sam_plus.pdn",
      gapScale: 1.0,
      leadKeepS: 0.025,
    }),
  }),
});

export class UnsupportedError extends Error {
  constructor(message, code = "WASM_SIMD_UNSUPPORTED", capabilities = null) {
    super(message);
    this.name = "UnsupportedError";
    this.code = code;
    this.capabilities = capabilities;
  }
}

const SIMD128_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x0a, 0x01, 0x08, 0x00,
  0x41, 0x00, 0xfd, 0x0f, 0xfd, 0x62, 0x0b,
]);

// Minimal module using i8x16.splat + i8x16.relaxed_swizzle (0xfd 0x80 0x02).
const RELAXED_SIMD_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x0f, 0x01, 0x0d, 0x00,
  0x41, 0x00, 0xfd, 0x0f,
  0x41, 0x00, 0xfd, 0x0f,
  0xfd, 0x80, 0x02, 0x0b,
]);

function createAbortError(message = "Synthesis aborted") {
  if (typeof DOMException === "function") {
    return new DOMException(message, "AbortError");
  }
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) {
    throw createAbortError();
  }
}

export function detectWasmCapabilities() {
  const wasm =
    typeof WebAssembly === "object" &&
    WebAssembly !== null &&
    typeof WebAssembly.validate === "function";
  if (!wasm) {
    return { wasm: false, simd128: false, relaxedSimd: false, tier: "none" };
  }

  let simd128 = false;
  let relaxedSimd = false;
  try {
    simd128 = WebAssembly.validate(SIMD128_PROBE);
    relaxedSimd = simd128 && WebAssembly.validate(RELAXED_SIMD_PROBE);
  } catch {
    simd128 = false;
    relaxedSimd = false;
  }

  const tier = relaxedSimd ? "relaxed-simd" : simd128 ? "simd128" : "none";
  return { wasm, simd128, relaxedSimd, tier };
}

function openCacheDb(dbName) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
        db.createObjectStore(CACHE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readCachedBuffer(dbName, key) {
  try {
    const db = await openCacheDb(dbName);
    return await new Promise((resolve) => {
      const tx = db.transaction(CACHE_STORE_NAME, "readonly");
      const req = tx.objectStore(CACHE_STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function writeCachedBuffer(dbName, key, buffer) {
  try {
    const db = await openCacheDb(dbName);
    return await new Promise((resolve) => {
      const tx = db.transaction(CACHE_STORE_NAME, "readwrite");
      tx.objectStore(CACHE_STORE_NAME).put(buffer, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
}

export async function purgeLegacyCache(dbName = LEGACY_CACHE_DB_NAME) {
  if (typeof indexedDB === "undefined" || typeof indexedDB.deleteDatabase !== "function") {
    return false;
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function fetchBufferWithProgress(url, { onProgress, fetchImpl = fetch, stage = "model" } = {}) {
  const resp = await fetchImpl(url);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} fetching ${stage} (${url})`);
  }
  const lengthHeader = resp.headers && typeof resp.headers.get === "function"
    ? resp.headers.get("Content-Length")
    : null;
  const total = lengthHeader ? parseInt(lengthHeader, 10) : 0;

  if (!resp.body || typeof resp.body.getReader !== "function") {
    const buf = await resp.arrayBuffer();
    if (onProgress) {
      onProgress({ loaded: buf.byteLength, total: total || buf.byteLength, pct: 100, stage });
    }
    return buf;
  }

  const reader = resp.body.getReader();
  const parts = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    if (onProgress) {
      const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      onProgress({ loaded, total, pct, stage });
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  if (onProgress) {
    onProgress({ loaded, total: total || loaded, pct: 100, stage });
  }
  return merged.buffer;
}

function normalizeInputIds(inputIds) {
  if (inputIds instanceof Int32Array) {
    return inputIds;
  }
  if (inputIds instanceof BigInt64Array) {
    const out = new Int32Array(inputIds.length);
    for (let i = 0; i < inputIds.length; i++) {
      out[i] = Number(inputIds[i]);
    }
    return out;
  }
  if (ArrayBuffer.isView(inputIds) || Array.isArray(inputIds)) {
    return Int32Array.from(inputIds, (v) => Number(v));
  }
  throw new TypeError("inputIds must be an Int32Array, BigInt64Array, TypedArray, or Array");
}

function findLeadTrimIndex(samples, leadKeepSamples, silenceThreshold) {
  let firstActive = -1;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > silenceThreshold) {
      firstActive = i;
      break;
    }
  }
  if (firstActive === -1) {
    return Math.min(leadKeepSamples, samples.length);
  }
  return Math.max(0, firstActive - leadKeepSamples);
}

function applyEdgeFade(samples, fadeInSamples, fadeOutSamples) {
  const len = samples.length;
  const maxFade = Math.floor(len / 2);
  const nIn = Math.min(fadeInSamples, maxFade);
  const nOut = Math.min(fadeOutSamples, maxFade);

  for (let i = 0; i < nIn; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / Math.max(1, nIn)));
    samples[i] *= gain;
  }
  for (let i = 0; i < nOut; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / Math.max(1, nOut)));
    samples[len - 1 - i] *= gain;
  }
}

export function joinAudioChunks(
  chunks,
  {
    sampleRate = DEFAULT_SAMPLE_RATE,
    gapScale = 1.0,
    leadKeepS = 0.025,
    baseGapS = 0.12,
    silenceThreshold = 1e-3,
    fadeMs = 4,
    gaps = null,
  } = {}
) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return new Float32Array(0);
  }

  const valid = chunks.filter((c) => c instanceof Float32Array && c.length > 0);
  if (valid.length === 0) {
    return new Float32Array(0);
  }
  if (valid.length === 1) {
    return new Float32Array(valid[0]);
  }

  const leadKeepSamples = Math.max(0, Math.round(leadKeepS * sampleRate));
  const fadeSamples = Math.max(0, Math.round((fadeMs / 1000) * sampleRate));

  const processed = valid.map((chunk, index) => {
    const start = index > 0 ? findLeadTrimIndex(chunk, leadKeepSamples, silenceThreshold) : 0;
    const copy = chunk.slice(start);
    const fadeIn = index > 0 ? fadeSamples : 0;
    const fadeOut = index < valid.length - 1 ? fadeSamples : 0;
    applyEdgeFade(copy, fadeIn, fadeOut);
    return copy;
  });

  const gapCounts = [];
  let totalLength = 0;
  for (let i = 0; i < processed.length; i++) {
    totalLength += processed[i].length;
    if (i < processed.length - 1) {
      const gapSec = Array.isArray(gaps) && typeof gaps[i] === "number" ? gaps[i] : baseGapS;
      const gapLen = Math.max(0, Math.round(gapSec * gapScale * sampleRate));
      gapCounts.push(gapLen);
      totalLength += gapLen;
    }
  }

  const out = new Float32Array(totalLength);
  let cursor = 0;
  for (let i = 0; i < processed.length; i++) {
    out.set(processed[i], cursor);
    cursor += processed[i].length;
    if (i < gapCounts.length) {
      cursor += gapCounts[i];
    }
  }
  return out;
}

export function createAbortableRunner() {
  let current = null;

  function cancel() {
    if (current) {
      current.abort();
      current = null;
    }
  }

  function start() {
    cancel();
    const controller = new AbortController();
    current = controller;
    return {
      signal: controller.signal,
      controller,
      isCurrent: () => current === controller,
      finish: () => {
        if (current === controller) {
          current = null;
        }
      },
    };
  }

  async function run(task) {
    const handle = start();
    try {
      return await task(handle.signal);
    } finally {
      handle.finish();
    }
  }

  return {
    start,
    cancel,
    run,
    get active() {
      return current !== null;
    },
  };
}

export class ArboWasmRuntime {
  constructor({ backend, backendTier, sampleRate = DEFAULT_SAMPLE_RATE, maxTokens = DEFAULT_MAX_TOKENS }) {
    this._backend = backend;
    this._backendTier = backendTier;
    this._sampleRate = sampleRate;
    this._maxTokens = maxTokens;
    this._disposed = false;
  }

  get sampleRate() {
    return this._sampleRate;
  }

  get maxTokens() {
    return this._maxTokens;
  }

  get backendTier() {
    return this._backendTier;
  }

  get hasStreaming() {
    return Boolean(
      this._backend &&
      this._backend.hasStreaming !== false &&
      typeof this._backend.synthesizeStream === "function"
    );
  }

  get disposed() {
    return this._disposed;
  }

  static async load({
    modelUrl,
    wasmUrl,
    relaxedWasmUrl,
    cacheKey,
    cacheDbName = CACHE_DB_NAME,
    sampleRate = DEFAULT_SAMPLE_RATE,
    maxTokens = DEFAULT_MAX_TOKENS,
    onProgress,
    moduleFactory,
    fetchImpl = fetch,
  } = {}) {
    const capabilities = detectWasmCapabilities();
    if (!capabilities.wasm || !capabilities.simd128) {
      throw new UnsupportedError(
        "Browser ini tidak mendukung WebAssembly SIMD128 yang diperlukan oleh ArboTTS WASM.",
        "WASM_SIMD_UNSUPPORTED",
        capabilities
      );
    }

    if (!modelUrl) {
      throw new TypeError("ArboWasmRuntime.load requires modelUrl");
    }

    const selectedWasmUrl =
      capabilities.relaxedSimd && relaxedWasmUrl ? relaxedWasmUrl : wasmUrl;
    const key = cacheKey || modelUrl;

    let modelBuffer = await readCachedBuffer(cacheDbName, key);
    if (modelBuffer) {
      if (onProgress) {
        onProgress({ loaded: modelBuffer.byteLength, total: modelBuffer.byteLength, pct: 100, stage: "cache" });
      }
    } else {
      modelBuffer = await fetchBufferWithProgress(modelUrl, { onProgress, fetchImpl, stage: "model" });
      await writeCachedBuffer(cacheDbName, key, modelBuffer);
    }

    if (cacheDbName === CACHE_DB_NAME) {
      await purgeLegacyCache(LEGACY_CACHE_DB_NAME);
    }

    let backend;
    if (typeof moduleFactory === "function") {
      backend = await moduleFactory({
        modelBuffer,
        wasmUrl: selectedWasmUrl,
        capabilities,
        sampleRate,
        maxTokens,
      });
    } else {
      if (!selectedWasmUrl) {
        throw new TypeError("ArboWasmRuntime.load requires wasmUrl (or relaxedWasmUrl) when moduleFactory is omitted");
      }
      const wasmBuffer = await fetchBufferWithProgress(selectedWasmUrl, {
        onProgress,
        fetchImpl,
        stage: "wasm",
      });
      const compiled = await WebAssembly.compile(wasmBuffer);
      throw new Error(
        `WASM module compiled (${selectedWasmUrl}, ${compiled ? "ready" : "invalid"}), but JS binding adapter (moduleFactory) is not yet attached.`
      );
    }

    if (!backend || typeof backend.synthesize !== "function") {
      throw new TypeError("WASM backend must expose synthesize(inputIds, speed) returning a Float32Array");
    }

    return new ArboWasmRuntime({
      backend,
      backendTier: capabilities.tier,
      sampleRate: backend.sampleRate || sampleRate,
      maxTokens: backend.maxTokens || maxTokens,
    });
  }

  _assertReady() {
    if (this._disposed || !this._backend) {
      throw new Error("ArboWasmRuntime has been disposed");
    }
  }

  async synthesize(inputIds, { speed = 1.0, signal } = {}) {
    this._assertReady();
    throwIfAborted(signal);

    const ids = normalizeInputIds(inputIds);
    if (ids.length === 0) {
      return new Float32Array(0);
    }
    if (ids.length > this._maxTokens) {
      throw new RangeError(`Token sequence length ${ids.length} exceeds maxTokens ${this._maxTokens}`);
    }

    const raw = await this._backend.synthesize(ids, Number(speed), signal);
    throwIfAborted(signal);

    // Copy out immediately so subsequent runs may overwrite WASM linear memory safely.
    if (raw instanceof Float32Array) {
      return new Float32Array(raw);
    }
    return Float32Array.from(raw);
  }

  async synthesizeStream(
    chunks,
    { speed = 1.0, gapScale = 1.0, leadKeepS = 0.025, chunkFrames = 48, signal, onChunk } = {}
  ) {
    this._assertReady();
    throwIfAborted(signal);

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return {
        audio: new Float32Array(0),
        firstAudioMs: 0,
        totalMs: 0,
        chunkCount: 0,
        frameChunkCount: 0,
        streaming: this.hasStreaming,
      };
    }

    const startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    const outputs = [];
    const useBackendStream = this.hasStreaming;
    let firstAudioMs = 0;
    let hasFirstAudio = false;
    let frameChunkCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      throwIfAborted(signal);
      const ids = normalizeInputIds(chunks[i]);
      if (ids.length === 0) {
        outputs.push(new Float32Array(0));
        continue;
      }
      if (ids.length > this._maxTokens) {
        throw new RangeError(`Token sequence length ${ids.length} exceeds maxTokens ${this._maxTokens}`);
      }

      if (useBackendStream) {
        const subChunks = [];
        let subLen = 0;
        let frameIndex = 0;
        for await (const rawFrame of this._backend.synthesizeStream(ids, Number(speed), { chunkFrames, signal })) {
          throwIfAborted(signal);
          const frameAudio = rawFrame instanceof Float32Array ? new Float32Array(rawFrame) : Float32Array.from(rawFrame);
          if (frameAudio.length === 0) continue;

          if (!hasFirstAudio) {
            firstAudioMs = now() - startTime;
            hasFirstAudio = true;
          }
          subChunks.push(frameAudio);
          subLen += frameAudio.length;
          frameChunkCount += 1;

          if (typeof onChunk === "function") {
            onChunk(frameAudio, {
              index: i,
              frameIndex,
              total: chunks.length,
              tokenCount: ids.length,
              firstAudioMs,
              sampleRate: this._sampleRate,
              streaming: true,
            });
          }
          frameIndex += 1;
        }

        const merged = new Float32Array(subLen);
        let offset = 0;
        for (const sub of subChunks) {
          merged.set(sub, offset);
          offset += sub.length;
        }
        outputs.push(merged);
      } else {
        const chunkAudio = await this.synthesize(ids, { speed, signal });
        throwIfAborted(signal);

        if (!hasFirstAudio) {
          firstAudioMs = now() - startTime;
          hasFirstAudio = true;
        }

        outputs.push(chunkAudio);
        frameChunkCount += 1;
        if (typeof onChunk === "function") {
          onChunk(chunkAudio, {
            index: i,
            frameIndex: 0,
            total: chunks.length,
            tokenCount: ids.length,
            firstAudioMs,
            sampleRate: this._sampleRate,
            streaming: false,
          });
        }
      }
    }

    const audio = joinAudioChunks(outputs, {
      sampleRate: this._sampleRate,
      gapScale,
      leadKeepS,
    });
    const totalMs = now() - startTime;

    return {
      audio,
      firstAudioMs,
      totalMs,
      chunkCount: outputs.length,
      frameChunkCount,
      streaming: useBackendStream,
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._backend && typeof this._backend.dispose === "function") {
      this._backend.dispose();
    }
    this._backend = null;
  }
}
