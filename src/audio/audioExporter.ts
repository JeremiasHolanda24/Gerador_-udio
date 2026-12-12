import { ArrayBufferTarget, Muxer } from "webm-muxer";
import { AudioExportFormat, ExportMode } from "../types/solaris";
import {
  OptimizeAudioOptions,
  encodePcmToFlacArrayBuffer,
  encodePcmToMp3ArrayBuffer,
  encodePcmToWavArrayBuffer,
  optimizeRawAudio,
  quantizeFloatToPcm16,
} from "./audioEncodingCore";
import type {
  AudioExportWorkerRequest,
  AudioExportWorkerResponse,
  WorkerEncodeTask,
} from "./audioExportWorker";
import AudioExportWorker from "./audioExportWorker?worker";

export type { OptimizeAudioOptions };
export { quantizeFloatToPcm16 };

export interface OptimizedExportResult {
  blob: Blob;
  audioUrl: string;
  byteLength: number;
  wavBaselineBytes: number;
  savingsPercent: number;
  actualDurationSeconds: number;
  format: AudioExportFormat;
  fileExtension: string;
  mimeType: string;
  engineLabel: string;
  audioBuffer?: AudioBuffer;
}

// ============================================================================
// Lazily Managed Background Web Worker Bridge with Health Check & Fast Fallback
// ============================================================================

interface PendingWorkerJob {
  resolve: (value: Extract<AudioExportWorkerResponse, { ok: true }> | null) => void;
  timerId: number;
}

let sharedWorker: Worker | null = null;
let workerDisabled = false;
let workerVerifiedPromise: Promise<boolean> | null = null;
let nextWorkerJobId = 1;
const pendingWorkerJobs = new Map<number, PendingWorkerJob>();

function disableAndClearWorker(reason?: string): void {
  void reason;
  workerDisabled = true;
  workerVerifiedPromise = null;
  pendingWorkerJobs.forEach((job) => {
    window.clearTimeout(job.timerId);
    job.resolve(null);
  });
  pendingWorkerJobs.clear();
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // ignore
    }
    sharedWorker = null;
  }
}

function getOrBootWorker(): Worker | null {
  if (workerDisabled || typeof Worker === "undefined") {
    return null;
  }
  if (!sharedWorker) {
    try {
      const worker = new AudioExportWorker();
      worker.onmessage = (ev: MessageEvent<AudioExportWorkerResponse>) => {
        const msg = ev.data;
        if (!msg || typeof msg.id !== "number") return;
        const job = pendingWorkerJobs.get(msg.id);
        if (!job) return;
        pendingWorkerJobs.delete(msg.id);
        window.clearTimeout(job.timerId);
        job.resolve(msg.ok ? msg : null);
      };
      worker.onerror = () => {
        disableAndClearWorker("worker error");
      };
      worker.onmessageerror = () => {
        disableAndClearWorker("worker messageerror");
      };
      sharedWorker = worker;
    } catch {
      workerDisabled = true;
      return null;
    }
  }
  return sharedWorker;
}

function sendWorkerRequest(
  worker: Worker,
  task: WorkerEncodeTask,
  leftBuffer: ArrayBuffer,
  rightBuffer: ArrayBuffer,
  sampleRate: number,
  exportMode: ExportMode,
  timeoutMs: number,
  disableOnTimeout: boolean
): Promise<Extract<AudioExportWorkerResponse, { ok: true }> | null> {
  const id = nextWorkerJobId++;
  return new Promise((resolve) => {
    const timerId = window.setTimeout(() => {
      if (!pendingWorkerJobs.has(id)) return;
      pendingWorkerJobs.delete(id);
      if (disableOnTimeout) {
        disableAndClearWorker("worker timeout");
      } else {
        resolve(null);
      }
    }, timeoutMs);

    pendingWorkerJobs.set(id, { resolve, timerId });

    const payload: AudioExportWorkerRequest = {
      id,
      task,
      leftBuffer,
      rightBuffer,
      sampleRate,
      exportMode,
    };

    try {
      worker.postMessage(payload, [leftBuffer, rightBuffer]);
    } catch {
      pendingWorkerJobs.delete(id);
      window.clearTimeout(timerId);
      resolve(null);
    }
  });
}

async function ensureWorkerHealthy(): Promise<Worker | null> {
  const worker = getOrBootWorker();
  if (!worker) return null;

  if (!workerVerifiedPromise) {
    workerVerifiedPromise = sendWorkerRequest(
      worker,
      "ping",
      new ArrayBuffer(0),
      new ArrayBuffer(0),
      44100,
      "seamless-loop",
      600,
      true
    ).then((res) => res !== null);
  }

  const healthy = await workerVerifiedPromise;
  if (!healthy || workerDisabled || !sharedWorker) {
    return null;
  }
  return sharedWorker;
}

function cloneChannelArrayBuffer(channel: Float32Array): ArrayBuffer {
  const copy = new Float32Array(channel.length);
  copy.set(channel);
  return copy.buffer;
}

async function runWorkerEncodeTask(
  task: Exclude<WorkerEncodeTask, "ping">,
  leftBuffer: ArrayBuffer,
  rightBuffer: ArrayBuffer,
  sampleRate: number,
  exportMode: ExportMode
): Promise<Extract<AudioExportWorkerResponse, { ok: true }> | null> {
  const worker = await ensureWorkerHealthy();
  if (!worker) {
    return null;
  }
  return sendWorkerRequest(
    worker,
    task,
    leftBuffer,
    rightBuffer,
    sampleRate,
    exportMode,
    5000,
    true
  );
}

// ============================================================================
// Public DSP & Container Helpers (reusing audioEncodingCore)
// ============================================================================

export function optimizeAudioBuffer(
  buffer: AudioBuffer,
  exportMode: ExportMode,
  options: OptimizeAudioOptions = {}
) {
  const rawL = buffer.getChannelData(0);
  const rawR =
    buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0);
  return optimizeRawAudio(rawL, rawR, buffer.sampleRate, exportMode, options);
}

export function encodePcmToWavBlob(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): Blob {
  const buffer = encodePcmToWavArrayBuffer(leftPcm16, rightPcm16, sampleRate);
  return new Blob([buffer], { type: "audio/wav" });
}

export async function encodePcmToMp3Blob(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): Promise<Blob> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const buffer = encodePcmToMp3ArrayBuffer(leftPcm16, rightPcm16, sampleRate);
  return new Blob([buffer], { type: "audio/mpeg" });
}

export async function encodePcmToFlacBlob(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): Promise<Blob> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const buffer = encodePcmToFlacArrayBuffer(leftPcm16, rightPcm16, sampleRate);
  return new Blob([buffer], { type: "audio/flac" });
}

// ============================================================================
// High-Fidelity WebM/Opus (192 kbps) Encoder via WebCodecs + webm-muxer
// ============================================================================

function linearResampleChannel(
  input: Float32Array,
  targetFrames: number
): Float32Array {
  const out = new Float32Array(targetFrames);
  if (input.length === 0) return out;
  const ratio = (input.length - 1) / Math.max(1, targetFrames - 1);
  for (let i = 0; i < targetFrames; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx];
    const s1 = idx + 1 < input.length ? input[idx + 1] : s0;
    out[i] = s0 + frac * (s1 - s0);
  }
  return out;
}

async function resampleTo48k(
  left: Float32Array,
  right: Float32Array,
  sourceRate: number
): Promise<{ left: Float32Array; right: Float32Array; frameCount: number }> {
  if (sourceRate === 48000) {
    return { left, right, frameCount: left.length };
  }
  const targetFrames = Math.ceil((left.length / sourceRate) * 48000);
  if (typeof OfflineAudioContext === "undefined") {
    return {
      left: linearResampleChannel(left, targetFrames),
      right: linearResampleChannel(right, targetFrames),
      frameCount: targetFrames,
    };
  }
  try {
    const offline = new OfflineAudioContext(2, targetFrames, 48000);
    const srcBuffer = offline.createBuffer(2, left.length, sourceRate);
    srcBuffer.copyToChannel(new Float32Array(left), 0);
    srcBuffer.copyToChannel(new Float32Array(right), 1);

    const src = offline.createBufferSource();
    src.buffer = srcBuffer;
    src.connect(offline.destination);
    src.start(0);

    let timerId: ReturnType<typeof setTimeout> | undefined;
    try {
      const rendered = await Promise.race([
        offline.startRendering(),
        new Promise<never>((_, reject) => {
          timerId = setTimeout(() => reject(new Error("resample timeout")), 1200);
        }),
      ]);
      return {
        left: rendered.getChannelData(0),
        right: rendered.getChannelData(1),
        frameCount: rendered.length,
      };
    } finally {
      if (timerId !== undefined) clearTimeout(timerId);
    }
  } catch {
    return {
      left: linearResampleChannel(left, targetFrames),
      right: linearResampleChannel(right, targetFrames),
      frameCount: targetFrames,
    };
  }
}

export async function encodePcmToOpusWebmBlob(
  leftFloat: Float32Array,
  rightFloat: Float32Array,
  sourceSampleRate: number
): Promise<Blob | null> {
  if (
    typeof AudioEncoder === "undefined" ||
    typeof AudioData === "undefined"
  ) {
    return null;
  }

  const config: AudioEncoderConfig = {
    codec: "opus",
    sampleRate: 48000,
    numberOfChannels: 2,
    bitrate: 192_000,
  };

  try {
    let supportTimer: ReturnType<typeof setTimeout> | undefined;
    const support = await Promise.race([
      AudioEncoder.isConfigSupported(config),
      new Promise<{ supported: boolean }>((resolve) => {
        supportTimer = setTimeout(() => resolve({ supported: false }), 1200);
      }),
    ]).finally(() => {
      if (supportTimer !== undefined) clearTimeout(supportTimer);
    });
    if (!support.supported) {
      return null;
    }

    const resampled = await resampleTo48k(leftFloat, rightFloat, sourceSampleRate);
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      audio: {
        codec: "A_OPUS",
        sampleRate: 48000,
        numberOfChannels: 2,
      },
    });

    let encodeError: unknown = null;
    const encoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encodeError = err;
      },
    });

    encoder.configure(config);

    const chunkFrames = 9600;
    for (let offset = 0; offset < resampled.frameCount; offset += chunkFrames) {
      if (encodeError) throw encodeError;
      const count = Math.min(chunkFrames, resampled.frameCount - offset);
      const planar = new Float32Array(count * 2);
      planar.set(resampled.left.subarray(offset, offset + count), 0);
      planar.set(resampled.right.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate: 48000,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / 48000) * 1_000_000),
        data: planar,
      });

      encoder.encode(audioData);
      audioData.close();
    }

    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        encoder.flush(),
        new Promise<never>((_, reject) => {
          flushTimer = setTimeout(() => reject(new Error("Opus flush timeout")), 2500);
        }),
      ]);
    } finally {
      if (flushTimer !== undefined) clearTimeout(flushTimer);
    }
    encoder.close();
    if (encodeError) throw encodeError;

    muxer.finalize();
    return new Blob([target.buffer], { type: "audio/webm" });
  } catch {
    return null;
  }
}

// ============================================================================
// Worker-First Packaging Pipeline with Guaranteed Non-Blocking Fallback
// ============================================================================

export async function packageOptimizedAudio(
  renderedBuffer: AudioBuffer,
  exportMode: ExportMode,
  requestedFormat: AudioExportFormat
): Promise<OptimizedExportResult> {
  const rawL = renderedBuffer.getChannelData(0);
  const rawR =
    renderedBuffer.numberOfChannels > 1
      ? renderedBuffer.getChannelData(1)
      : renderedBuffer.getChannelData(0);
  const sampleRate = renderedBuffer.sampleRate;

  let actualFormat: AudioExportFormat = requestedFormat;
  let blob: Blob | null = null;
  let frameCount = renderedBuffer.length;
  let fileExtension = "flac";
  let mimeType = "audio/flac";
  let engineLabel =
    exportMode === "seamless-loop"
      ? "Loop Perfeito · FLAC Sem Perdas"
      : "Faixa Completa · FLAC Sem Perdas";

  // Path 1: Worker-accelerated MP3, FLAC, or WAV
  if (
    requestedFormat === "mp3" ||
    requestedFormat === "flac" ||
    requestedFormat === "wav"
  ) {
    const workerRes = await runWorkerEncodeTask(
      requestedFormat,
      cloneChannelArrayBuffer(rawL),
      cloneChannelArrayBuffer(rawR),
      sampleRate,
      exportMode
    );

    if (workerRes?.encodedBuffer) {
      frameCount = workerRes.frameCount;
      if (requestedFormat === "mp3") {
        blob = new Blob([workerRes.encodedBuffer], { type: "audio/mpeg" });
        fileExtension = "mp3";
        mimeType = "audio/mpeg";
        engineLabel =
          exportMode === "seamless-loop"
            ? "Loop Perfeito · MP3 192 kbps"
            : "Faixa Completa · MP3 192 kbps";
      } else if (requestedFormat === "wav") {
        blob = new Blob([workerRes.encodedBuffer], { type: "audio/wav" });
        fileExtension = "wav";
        mimeType = "audio/wav";
        engineLabel =
          exportMode === "seamless-loop"
            ? "Loop Perfeito · WAV Otimizado"
            : "Faixa Completa · WAV Otimizado";
      } else {
        blob = new Blob([workerRes.encodedBuffer], { type: "audio/flac" });
        fileExtension = "flac";
        mimeType = "audio/flac";
      }
    }
  }

  // Path 2: WebM/Opus (Worker normalizes/trims floats; WebCodecs Opus muxes; fallback to FLAC)
  if (requestedFormat === "opus-webm") {
    let leftFloat: Float32Array;
    let rightFloat: Float32Array;

    const workerFloat = await runWorkerEncodeTask(
      "optimize-float",
      cloneChannelArrayBuffer(rawL),
      cloneChannelArrayBuffer(rawR),
      sampleRate,
      exportMode
    );

    if (workerFloat?.leftFloatBuffer && workerFloat.rightFloatBuffer) {
      frameCount = workerFloat.frameCount;
      leftFloat = new Float32Array(workerFloat.leftFloatBuffer);
      rightFloat = new Float32Array(workerFloat.rightFloatBuffer);
    } else {
      const optimized = optimizeAudioBuffer(renderedBuffer, exportMode, {
        needFloat: true,
        needPcm16: false,
      });
      frameCount = optimized.frameCount;
      leftFloat = optimized.leftFloat;
      rightFloat = optimized.rightFloat;
    }

    blob = await encodePcmToOpusWebmBlob(leftFloat, rightFloat, sampleRate);
    if (blob) {
      fileExtension = "webm";
      mimeType = "audio/webm";
      engineLabel =
        exportMode === "seamless-loop"
          ? "Loop Perfeito · Opus Ultra Leve"
          : "Faixa Completa · Opus Ultra Leve";
    } else {
      actualFormat = "flac";
      const workerFlac = await runWorkerEncodeTask(
        "flac-from-float",
        cloneChannelArrayBuffer(leftFloat),
        cloneChannelArrayBuffer(rightFloat),
        sampleRate,
        exportMode
      );
      if (workerFlac?.encodedBuffer) {
        blob = new Blob([workerFlac.encodedBuffer], { type: "audio/flac" });
      } else {
        const { leftPcm16, rightPcm16 } = quantizeFloatToPcm16(
          leftFloat,
          rightFloat
        );
        blob = await encodePcmToFlacBlob(leftPcm16, rightPcm16, sampleRate);
      }
    }
  }

  // Fallback path if Worker was unavailable or failed
  if (!blob) {
    const optimized = optimizeAudioBuffer(renderedBuffer, exportMode, {
      needFloat: false,
      needPcm16: true,
    });
    frameCount = optimized.frameCount;

    if (actualFormat === "mp3") {
      blob = await encodePcmToMp3Blob(
        optimized.leftPcm16,
        optimized.rightPcm16,
        optimized.sampleRate
      );
      fileExtension = "mp3";
      mimeType = "audio/mpeg";
      engineLabel =
        exportMode === "seamless-loop"
          ? "Loop Perfeito · MP3 192 kbps"
          : "Faixa Completa · MP3 192 kbps";
    } else if (actualFormat === "flac") {
      blob = await encodePcmToFlacBlob(
        optimized.leftPcm16,
        optimized.rightPcm16,
        optimized.sampleRate
      );
      fileExtension = "flac";
      mimeType = "audio/flac";
      engineLabel =
        exportMode === "seamless-loop"
          ? "Loop Perfeito · FLAC Sem Perdas"
          : "Faixa Completa · FLAC Sem Perdas";
    } else {
      blob = encodePcmToWavBlob(
        optimized.leftPcm16,
        optimized.rightPcm16,
        optimized.sampleRate
      );
      actualFormat = "wav";
      fileExtension = "wav";
      mimeType = "audio/wav";
      engineLabel =
        exportMode === "seamless-loop"
          ? "Loop Perfeito · WAV Otimizado"
          : "Faixa Completa · WAV Otimizado";
    }
  }

  const actualDurationSeconds = Math.round((frameCount / sampleRate) * 10) / 10;
  const wavBaselineBytes = 44 + frameCount * 2 * 2;
  const savingsPercent = Math.max(
    0,
    Math.round((1 - blob.size / wavBaselineBytes) * 100)
  );
  const audioUrl = URL.createObjectURL(blob);

  return {
    blob,
    audioUrl,
    byteLength: blob.size,
    wavBaselineBytes,
    savingsPercent,
    actualDurationSeconds,
    format: actualFormat,
    fileExtension,
    mimeType,
    engineLabel,
    audioBuffer: renderedBuffer,
  };
}
