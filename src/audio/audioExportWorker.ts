/// <reference lib="webworker" />

import { ExportMode } from "../types/solaris";
import {
  encodePcmToFlacArrayBuffer,
  encodePcmToMp3ArrayBuffer,
  encodePcmToWavArrayBuffer,
  optimizeRawAudio,
  quantizeFloatToPcm16,
} from "./audioEncodingCore";

export type WorkerEncodeTask =
  | "ping"
  | "mp3"
  | "flac"
  | "wav"
  | "optimize-float"
  | "flac-from-float";

export interface AudioExportWorkerRequest {
  id: number;
  task: WorkerEncodeTask;
  leftBuffer: ArrayBuffer;
  rightBuffer: ArrayBuffer;
  sampleRate: number;
  exportMode: ExportMode;
}

export type AudioExportWorkerResponse =
  | {
      id: number;
      ok: true;
      task: WorkerEncodeTask;
      frameCount: number;
      sampleRate: number;
      encodedBuffer?: ArrayBuffer;
      leftFloatBuffer?: ArrayBuffer;
      rightFloatBuffer?: ArrayBuffer;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (ev: MessageEvent<AudioExportWorkerRequest>) => {
  const { id, task, leftBuffer, rightBuffer, sampleRate, exportMode } = ev.data;

  try {
    if (task === "ping") {
      const response: AudioExportWorkerResponse = {
        id,
        ok: true,
        task: "ping",
        frameCount: 0,
        sampleRate,
      };
      ctx.postMessage(response);
      return;
    }

    const rawL = new Float32Array(leftBuffer);
    const rawR = new Float32Array(rightBuffer);

    if (task === "optimize-float") {
      const optimized = optimizeRawAudio(rawL, rawR, sampleRate, exportMode, {
        needFloat: true,
        needPcm16: false,
      });
      const outLeft = optimized.leftFloat.buffer;
      const outRight = optimized.rightFloat.buffer;
      const response: AudioExportWorkerResponse = {
        id,
        ok: true,
        task,
        frameCount: optimized.frameCount,
        sampleRate: optimized.sampleRate,
        leftFloatBuffer: outLeft,
        rightFloatBuffer: outRight,
      };
      ctx.postMessage(response, [outLeft, outRight]);
      return;
    }

    if (task === "flac-from-float") {
      const { leftPcm16, rightPcm16 } = quantizeFloatToPcm16(rawL, rawR);
      const encodedBuffer = encodePcmToFlacArrayBuffer(
        leftPcm16,
        rightPcm16,
        sampleRate
      );
      const response: AudioExportWorkerResponse = {
        id,
        ok: true,
        task,
        frameCount: rawL.length,
        sampleRate,
        encodedBuffer,
      };
      ctx.postMessage(response, [encodedBuffer]);
      return;
    }

    const optimized = optimizeRawAudio(rawL, rawR, sampleRate, exportMode, {
      needFloat: false,
      needPcm16: true,
    });

    const encodedBuffer =
      task === "wav"
        ? encodePcmToWavArrayBuffer(
            optimized.leftPcm16,
            optimized.rightPcm16,
            optimized.sampleRate
          )
        : task === "mp3"
          ? encodePcmToMp3ArrayBuffer(
              optimized.leftPcm16,
              optimized.rightPcm16,
              optimized.sampleRate
            )
          : encodePcmToFlacArrayBuffer(
              optimized.leftPcm16,
              optimized.rightPcm16,
              optimized.sampleRate
            );

    const response: AudioExportWorkerResponse = {
      id,
      ok: true,
      task,
      frameCount: optimized.frameCount,
      sampleRate: optimized.sampleRate,
      encodedBuffer,
    };
    ctx.postMessage(response, [encodedBuffer]);
  } catch (err) {
    const response: AudioExportWorkerResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Erro interno no worker de áudio",
    };
    ctx.postMessage(response);
  }
};
