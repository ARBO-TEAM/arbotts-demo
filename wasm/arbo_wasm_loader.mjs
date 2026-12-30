/**
 * Zero-dependency ESM loader implementing `moduleFactory` compatible with
 * `ArboWasmRuntime.load({ moduleFactory })` in `arbotts-demo/arbo_runtime.js`.
 */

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

function readCString(memory, ptr, len) {
  if (!ptr || !len) return "";
  const bytes = new Uint8Array(memory.buffer, ptr, len);
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * Normalize inputIds into Uint32Array for the WASM ABI.
 */
function toUint32Ids(inputIds) {
  if (inputIds instanceof Uint32Array) {
    return inputIds;
  }
  if (inputIds instanceof BigInt64Array) {
    const out = new Uint32Array(inputIds.length);
    for (let i = 0; i < inputIds.length; i++) {
      out[i] = Number(inputIds[i]);
    }
    return out;
  }
  if (ArrayBuffer.isView(inputIds) || Array.isArray(inputIds)) {
    const out = new Uint32Array(inputIds.length);
    for (let i = 0; i < inputIds.length; i++) {
      out[i] = Number(inputIds[i]);
    }
    return out;
  }
  throw new TypeError("inputIds must be an Array or TypedArray");
}

/**
 * Create a `moduleFactory` function for `ArboWasmRuntime.load`.
 *
 * Optional `options`:
 * - `fetchImpl`: custom fetch implementation (defaults to global `fetch`)
 * - `wasmBuffer`: optional pre-loaded ArrayBuffer/Uint8Array (useful in Node tests)
 */
export function createArboWasmModuleFactory(options = {}) {
  const fetchImpl = options.fetchImpl || (typeof fetch === "function" ? fetch : null);
  const preloadedWasm = options.wasmBuffer || null;

  return async function moduleFactory({
    modelBuffer,
    wasmUrl,
    sampleRate = 24000,
    maxTokens = 512,
  } = {}) {
    if (!modelBuffer || !(modelBuffer.byteLength > 0)) {
      throw new TypeError("moduleFactory requires a non-empty modelBuffer");
    }

    let wasmBytes;
    if (preloadedWasm) {
      wasmBytes = preloadedWasm instanceof Uint8Array
        ? preloadedWasm
        : new Uint8Array(preloadedWasm);
    } else {
      if (!wasmUrl) {
        throw new TypeError("moduleFactory requires wasmUrl when wasmBuffer is not provided");
      }
      if (!fetchImpl) {
        throw new Error("fetch is unavailable; provide options.fetchImpl or options.wasmBuffer");
      }
      const res = await fetchImpl(wasmUrl);
      if (!res.ok) {
        throw new Error(`Failed to fetch WASM module ${wasmUrl}: HTTP ${res.status}`);
      }
      wasmBytes = new Uint8Array(await res.arrayBuffer());
    }

    const { instance } = await WebAssembly.instantiate(wasmBytes, {});
    const exports = instance.exports;
    const memory = exports.memory;

    const modelU8 = modelBuffer instanceof Uint8Array
      ? modelBuffer
      : new Uint8Array(modelBuffer);
    const pdnLen = modelU8.byteLength;
    const pdnPtr = exports.arbo_alloc(pdnLen);
    if (!pdnPtr) {
      throw new Error("arbo_alloc failed for .pdn model buffer");
    }
    new Uint8Array(memory.buffer, pdnPtr, pdnLen).set(modelU8);

    const initRc = exports.arbo_init(pdnPtr, pdnLen);
    if (initRc !== 0) {
      const errMsg = readCString(memory, exports.arbo_error_ptr(), exports.arbo_error_len())
        || `arbo_init failed with code ${initRc}`;
      exports.arbo_free(pdnPtr, pdnLen);
      throw new Error(errMsg);
    }

    const resolvedSampleRate = exports.arbo_sample_rate() || sampleRate;
    const resolvedMaxTokens = exports.arbo_max_tokens() || maxTokens;
    let disposed = false;

    function assertAlive() {
      if (disposed) {
        throw new Error("arbo_wasm backend has been disposed");
      }
    }

    function synthesize(inputIds, speed = 1.0, signal) {
      assertAlive();
      throwIfAborted(signal);

      const ids = toUint32Ids(inputIds);
      if (ids.length === 0) {
        return new Float32Array(0);
      }
      if (ids.length > resolvedMaxTokens) {
        throw new RangeError(`Token sequence length ${ids.length} exceeds maxTokens ${resolvedMaxTokens}`);
      }

      const idsBytes = ids.byteLength;
      const idsPtr = exports.arbo_alloc(idsBytes);
      if (!idsPtr) {
        throw new Error("arbo_alloc failed for input_ids");
      }
      try {
        new Uint32Array(memory.buffer, idsPtr, ids.length).set(ids);
        const rc = exports.arbo_synthesize(idsPtr, ids.length, Number(speed));
        if (rc !== 0) {
          const errMsg = readCString(memory, exports.arbo_error_ptr(), exports.arbo_error_len())
            || `arbo_synthesize failed with code ${rc}`;
          throw new Error(errMsg);
        }
        throwIfAborted(signal);

        const outPtr = exports.arbo_output_ptr();
        const outLen = exports.arbo_output_len();
        if (!outLen) {
          return new Float32Array(0);
        }
        // Copy out immediately so callers hold an independent Float32Array.
        const view = new Float32Array(memory.buffer, outPtr, outLen);
        return new Float32Array(view);
      } finally {
        exports.arbo_free(idsPtr, idsBytes);
      }
    }

    const hasStreaming =
      typeof exports.arbo_stream_start === "function" &&
      typeof exports.arbo_stream_next === "function" &&
      typeof exports.arbo_stream_stop === "function";

    async function* synthesizeStream(
      inputIds,
      speed = 1.0,
      { chunkFrames = 48, signal, onChunk } = {},
    ) {
      assertAlive();
      throwIfAborted(signal);

      const ids = toUint32Ids(inputIds);
      if (ids.length === 0) {
        return;
      }
      if (ids.length > resolvedMaxTokens) {
        throw new RangeError(`Token sequence length ${ids.length} exceeds maxTokens ${resolvedMaxTokens}`);
      }

      if (!hasStreaming) {
        const full = synthesize(ids, speed, signal);
        if (full.length > 0) {
          if (typeof onChunk === "function") await onChunk(full, 0);
          yield full;
        }
        return;
      }

      const cf = Math.max(1, Math.trunc(Number(chunkFrames) || 48));
      const idsBytes = ids.byteLength;
      const idsPtr = exports.arbo_alloc(idsBytes);
      if (!idsPtr) {
        throw new Error("arbo_alloc failed for input_ids");
      }
      try {
        new Uint32Array(memory.buffer, idsPtr, ids.length).set(ids);
        const startRc = exports.arbo_stream_start(idsPtr, ids.length, Number(speed), cf);
        if (startRc !== 0) {
          const errMsg = readCString(memory, exports.arbo_error_ptr(), exports.arbo_error_len())
            || `arbo_stream_start failed with code ${startRc}`;
          throw new Error(errMsg);
        }
      } finally {
        exports.arbo_free(idsPtr, idsBytes);
      }

      let chunkIndex = 0;
      try {
        while (true) {
          assertAlive();
          throwIfAborted(signal);
          const rc = exports.arbo_stream_next();
          if (rc === 0) {
            break;
          }
          if (rc < 0) {
            const errMsg = readCString(memory, exports.arbo_error_ptr(), exports.arbo_error_len())
              || `arbo_stream_next failed with code ${rc}`;
            throw new Error(errMsg);
          }
          throwIfAborted(signal);
          const outPtr = exports.arbo_output_ptr();
          const outLen = exports.arbo_output_len();
          if (outLen > 0) {
            const chunk = new Float32Array(new Float32Array(memory.buffer, outPtr, outLen));
            if (typeof onChunk === "function") {
              await onChunk(chunk, chunkIndex);
            }
            yield chunk;
            chunkIndex += 1;
          }
        }
      } finally {
        if (!disposed) {
          exports.arbo_stream_stop();
        }
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (hasStreaming) {
        exports.arbo_stream_stop();
      }
      exports.arbo_destroy();
      exports.arbo_free(pdnPtr, pdnLen);
    }

    return {
      synthesize,
      synthesizeStream,
      hasStreaming,
      sampleRate: resolvedSampleRate,
      maxTokens: resolvedMaxTokens,
      memoryByteLength: () => memory.buffer.byteLength,
      dispose,
    };
  };
}
