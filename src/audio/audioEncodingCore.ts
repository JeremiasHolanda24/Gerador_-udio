import { Mp3Encoder } from "@breezystack/lamejs";
import { ExportMode } from "../types/solaris";

export interface OptimizeAudioOptions {
  needFloat?: boolean;
  needPcm16?: boolean;
}

export interface OptimizedRawAudio {
  leftFloat: Float32Array<ArrayBuffer>;
  rightFloat: Float32Array<ArrayBuffer>;
  leftPcm16: Int16Array<ArrayBuffer>;
  rightPcm16: Int16Array<ArrayBuffer>;
  frameCount: number;
  sampleRate: number;
}

const IS_LITTLE_ENDIAN =
  new Uint16Array(new Uint8Array([1, 0]).buffer)[0] === 1;

export function quantizeFloatToPcm16(
  leftFloat: Float32Array,
  rightFloat: Float32Array
): { leftPcm16: Int16Array; rightPcm16: Int16Array } {
  const frameCount = leftFloat.length;
  const leftPcm16 = new Int16Array(frameCount);
  const rightPcm16 = new Int16Array(frameCount);
  const ditherScale = 1 / 32768;
  let rng = 0x9e3779b9 | 0;

  for (let i = 0; i < frameCount; i++) {
    const l = leftFloat[i];
    const r = rightFloat[i];

    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    const u1 = rng * 2.3283064365386963e-10;
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    const u2 = rng * 2.3283064365386963e-10;
    const ditherL = (u1 + u2) * ditherScale;

    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    const v1 = rng * 2.3283064365386963e-10;
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    const v2 = rng * 2.3283064365386963e-10;
    const ditherR = (v1 + v2) * ditherScale;

    let sL = l + ditherL;
    if (sL > 1) sL = 1;
    else if (sL < -1) sL = -1;

    let sR = r + ditherR;
    if (sR > 1) sR = 1;
    else if (sR < -1) sR = -1;

    leftPcm16[i] = Math.round(sL < 0 ? sL * 32768 : sL * 32767);
    rightPcm16[i] = Math.round(sR < 0 ? sR * 32768 : sR * 32767);
  }

  return { leftPcm16, rightPcm16 };
}

export function optimizeRawAudio(
  rawL: Float32Array,
  rawR: Float32Array,
  sampleRate: number,
  exportMode: ExportMode,
  options: OptimizeAudioOptions = {}
): OptimizedRawAudio {
  const needFloat = options.needFloat ?? true;
  const needPcm16 = options.needPcm16 ?? true;

  let frameCount = rawL.length;

  // In cinematic mode, trim trailing near-silence below -72 dBFS (keeping 120ms tail)
  if (exportMode === "cinematic") {
    const threshold = 0.00025;
    let lastActive = frameCount - 1;
    while (
      lastActive > sampleRate &&
      Math.abs(rawL[lastActive]) < threshold &&
      Math.abs(rawR[lastActive]) < threshold
    ) {
      lastActive--;
    }
    const tailPad = Math.floor(sampleRate * 0.12);
    frameCount = Math.min(rawL.length, lastActive + tailPad);
  }

  // Find true peak across both channels
  let peak = 0;
  for (let i = 0; i < frameCount; i++) {
    const l = rawL[i];
    const r = rawR[i];
    const absL = l < 0 ? -l : l;
    const absR = r < 0 ? -r : r;
    if (absL > peak) peak = absL;
    if (absR > peak) peak = absR;
  }

  // Normalize to -0.5 dBFS (0.944) when quiet or gently tame hot peaks
  const targetPeak = 0.944;
  const normGain =
    peak > 0.001
      ? peak > targetPeak
        ? targetPeak / peak
        : Math.min(2.2, targetPeak / peak)
      : 1;

  const leftFloat = needFloat ? new Float32Array(frameCount) : new Float32Array(0);
  const rightFloat = needFloat ? new Float32Array(frameCount) : new Float32Array(0);
  const leftPcm16 = needPcm16 ? new Int16Array(frameCount) : new Int16Array(0);
  const rightPcm16 = needPcm16 ? new Int16Array(frameCount) : new Int16Array(0);

  // Fast inline xorshift32 PRNG for TPDF dither (zero Math.random() call overhead)
  const ditherScale = 1 / 32768;
  let rng = 0x9e3779b9 | 0;

  for (let i = 0; i < frameCount; i++) {
    let l = rawL[i] * normGain;
    let r = rawR[i] * normGain;

    if (l > 0.985 || l < -0.985) l = Math.tanh(l);
    if (r > 0.985 || r < -0.985) r = Math.tanh(r);

    if (needFloat) {
      leftFloat[i] = l;
      rightFloat[i] = r;
    }

    if (needPcm16) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const u1 = rng * 2.3283064365386963e-10;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const u2 = rng * 2.3283064365386963e-10;
      const ditherL = (u1 + u2) * ditherScale;

      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const v1 = rng * 2.3283064365386963e-10;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const v2 = rng * 2.3283064365386963e-10;
      const ditherR = (v1 + v2) * ditherScale;

      let sL = l + ditherL;
      if (sL > 1) sL = 1;
      else if (sL < -1) sL = -1;

      let sR = r + ditherR;
      if (sR > 1) sR = 1;
      else if (sR < -1) sR = -1;

      leftPcm16[i] = Math.round(sL < 0 ? sL * 32768 : sL * 32767);
      rightPcm16[i] = Math.round(sR < 0 ? sR * 32768 : sR * 32767);
    }
  }

  return {
    leftFloat,
    rightFloat,
    leftPcm16,
    rightPcm16,
    frameCount,
    sampleRate,
  };
}

// ============================================================================
// 16-bit Stereo WAV Encoder (Pure ArrayBuffer)
// ============================================================================

export function encodePcmToWavArrayBuffer(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): ArrayBuffer {
  const numFrames = leftPcm16.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  if (IS_LITTLE_ENDIAN) {
    const pcmOut = new Int16Array(arrayBuffer, 44);
    for (let i = 0, j = 0; i < numFrames; i++, j += 2) {
      pcmOut[j] = leftPcm16[i];
      pcmOut[j + 1] = rightPcm16[i];
    }
  } else {
    let offset = 44;
    for (let i = 0; i < numFrames; i++) {
      view.setInt16(offset, leftPcm16[i], true);
      view.setInt16(offset + 2, rightPcm16[i], true);
      offset += 4;
    }
  }

  return arrayBuffer;
}

// ============================================================================
// 192 kbps Stereo MP3 Encoder via @breezystack/lamejs
// ============================================================================

export function encodePcmToMp3ArrayBuffer(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): ArrayBuffer {
  const mp3Encoder = new Mp3Encoder(2, sampleRate, 192);
  const chunkSize = 1152 * 8;
  const mp3Chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < leftPcm16.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, leftPcm16.length);
    const leftChunk = leftPcm16.subarray(i, end);
    const rightChunk = rightPcm16.subarray(i, end);
    const encoded = mp3Encoder.encodeBuffer(leftChunk, rightChunk);
    if (encoded.length > 0) {
      mp3Chunks.push(encoded);
      totalBytes += encoded.length;
    }
  }

  const tail = mp3Encoder.flush();
  if (tail.length > 0) {
    mp3Chunks.push(tail);
    totalBytes += tail.length;
  }

  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of mp3Chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out.buffer;
}

// ============================================================================
// Pure-TypeScript RFC 9639 Lossless FLAC Encoder (Zero Quality Loss)
// ============================================================================

const CRC8_TABLE = (() => {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
    table[i] = crc;
  }
  return table;
})();

const CRC16_TABLE = (() => {
  const table = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
    }
    table[i] = crc;
  }
  return table;
})();

function computeCrc8(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0;
  for (let i = start; i < end; i++) {
    crc = CRC8_TABLE[crc ^ bytes[i]];
  }
  return crc;
}

function computeCrc16(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0;
  for (let i = start; i < end; i++) {
    crc = ((crc << 8) ^ CRC16_TABLE[((crc >> 8) ^ bytes[i]) & 0xff]) & 0xffff;
  }
  return crc;
}

class BitWriter {
  public buf: Uint8Array<ArrayBuffer>;
  public bytePos = 0;
  private bitBuffer = 0;
  private bitCount = 0;

  constructor(initialCapacity: number) {
    this.buf = new Uint8Array(new ArrayBuffer(initialCapacity));
  }

  private grow(extraBytes: number) {
    const nextSize = Math.max(
      this.buf.length * 2,
      this.bytePos + extraBytes + 4096
    );
    const next = new Uint8Array(new ArrayBuffer(nextSize));
    next.set(this.buf.subarray(0, this.bytePos));
    this.buf = next;
  }

  private ensureCapacity(extraBytes: number) {
    if (this.bytePos + extraBytes >= this.buf.length) {
      this.grow(extraBytes);
    }
  }

  public writeBits(value: number, count: number) {
    if (count <= 24 - this.bitCount) {
      const mask = (1 << count) - 1;
      this.bitBuffer = (this.bitBuffer << count) | (value & mask);
      this.bitCount += count;
      if (this.bitCount >= 8) {
        if (this.bytePos + 4 >= this.buf.length) this.grow(4);
        while (this.bitCount >= 8) {
          const shiftOut = this.bitCount - 8;
          this.buf[this.bytePos++] = (this.bitBuffer >>> shiftOut) & 0xff;
          this.bitCount = shiftOut;
          this.bitBuffer &= (1 << shiftOut) - 1;
        }
      }
      return;
    }

    let remaining = count;
    while (remaining > 0) {
      const take = Math.min(remaining, 24 - this.bitCount);
      const shift = remaining - take;
      const mask = (1 << take) - 1;
      const bits = (value >>> shift) & mask;
      this.bitBuffer = (this.bitBuffer << take) | bits;
      this.bitCount += take;
      remaining -= take;

      if (this.bitCount >= 8) {
        if (this.bytePos + 4 >= this.buf.length) this.grow(4);
        while (this.bitCount >= 8) {
          const shiftOut = this.bitCount - 8;
          this.buf[this.bytePos++] = (this.bitBuffer >>> shiftOut) & 0xff;
          this.bitCount = shiftOut;
          this.bitBuffer &= (1 << shiftOut) - 1;
        }
      }
    }
  }

  public writeSignedBits(value: number, count: number) {
    if (count <= 31) {
      const mask = (1 << count) - 1;
      this.writeBits(value & mask, count);
    } else {
      const hi = Math.floor(value / 0x10000);
      const lo = value & 0xffff;
      this.writeBits(hi & ((1 << (count - 16)) - 1), count - 16);
      this.writeBits(lo, 16);
    }
  }

  public writeUnaryZerosAndOne(zeros: number) {
    if (zeros < 16) {
      this.writeBits(1, zeros + 1);
      return;
    }
    let z = zeros;
    while (z >= 16) {
      this.writeBits(0, 16);
      z -= 16;
    }
    this.writeBits(1, z + 1);
  }

  public writeByte(byte: number) {
    if (this.bitCount === 0) {
      this.ensureCapacity(4);
      this.buf[this.bytePos++] = byte & 0xff;
    } else {
      this.writeBits(byte & 0xff, 8);
    }
  }

  public alignToByte() {
    if (this.bitCount > 0) {
      this.writeBits(0, 8 - this.bitCount);
    }
  }

  public writeUtf8Uint(val: number) {
    if (val < 0x80) {
      this.writeByte(val);
    } else if (val < 0x800) {
      this.writeByte(0xc0 | (val >> 6));
      this.writeByte(0x80 | (val & 0x3f));
    } else if (val < 0x10000) {
      this.writeByte(0xe0 | (val >> 12));
      this.writeByte(0x80 | ((val >> 6) & 0x3f));
      this.writeByte(0x80 | (val & 0x3f));
    } else if (val < 0x200000) {
      this.writeByte(0xf0 | (val >> 18));
      this.writeByte(0x80 | ((val >> 12) & 0x3f));
      this.writeByte(0x80 | ((val >> 6) & 0x3f));
      this.writeByte(0x80 | (val & 0x3f));
    } else {
      this.writeByte(0xf8 | (val >> 24));
      this.writeByte(0x80 | ((val >> 18) & 0x3f));
      this.writeByte(0x80 | ((val >> 12) & 0x3f));
      this.writeByte(0x80 | ((val >> 6) & 0x3f));
      this.writeByte(0x80 | (val & 0x3f));
    }
  }
}

function computeFixedResiduals(
  samples: Int32Array,
  n: number,
  order: number,
  outResiduals: Int32Array
): number {
  let absSum = 0;
  if (order === 0) {
    for (let i = 0; i < n; i++) {
      const r = samples[i];
      outResiduals[i] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 1) {
    for (let i = 1; i < n; i++) {
      const r = samples[i] - samples[i - 1];
      outResiduals[i] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 2) {
    for (let i = 2; i < n; i++) {
      const r = samples[i] - 2 * samples[i - 1] + samples[i - 2];
      outResiduals[i] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 3) {
    for (let i = 3; i < n; i++) {
      const r =
        samples[i] -
        3 * samples[i - 1] +
        3 * samples[i - 2] -
        samples[i - 3];
      outResiduals[i] = r;
      absSum += r < 0 ? -r : r;
    }
  } else {
    for (let i = 4; i < n; i++) {
      const r =
        samples[i] -
        4 * samples[i - 1] +
        6 * samples[i - 2] -
        4 * samples[i - 3] +
        samples[i - 4];
      outResiduals[i] = r;
      absSum += r < 0 ? -r : r;
    }
  }
  return absSum;
}

function encodeFixedSubframe(
  writer: BitWriter,
  samples: Int32Array,
  blockSize: number,
  bps: number,
  resScratch: Int32Array[],
  uScratch: Uint32Array
) {
  let bestOrder = 0;
  let bestSum = Infinity;
  const maxOrder = Math.min(4, blockSize - 1);

  for (let order = 0; order <= maxOrder; order++) {
    const sum = computeFixedResiduals(samples, blockSize, order, resScratch[order]);
    if (sum < bestSum) {
      bestSum = sum;
      bestOrder = order;
    }
  }

  const residuals = resScratch[bestOrder];

  let p = 0;
  if (blockSize >= 256) {
    for (let tryP = 4; tryP >= 1; tryP--) {
      const parts = 1 << tryP;
      if (blockSize % parts === 0 && blockSize / parts >= 16) {
        p = tryP;
        break;
      }
    }
  }

  const numPartitions = 1 << p;
  const partLen = blockSize / numPartitions;

  let maxU = 0;
  for (let i = bestOrder; i < blockSize; i++) {
    const v = residuals[i];
    const u = v >= 0 ? v * 2 : -v * 2 - 1;
    uScratch[i] = u;
    if (u > maxU) maxU = u;
  }

  if (bestOrder === 0 && maxU === 0) {
    writer.writeBits(0, 8);
    writer.writeSignedBits(samples[0], bps);
    return;
  }

  const useRice2 = maxU > 65535;
  const codingMethod = useRice2 ? 1 : 0;
  const paramBits = useRice2 ? 5 : 4;
  const maxParam = useRice2 ? 30 : 14;

  writer.writeBits((0 << 7) | ((8 + bestOrder) << 1) | 0, 8);

  for (let i = 0; i < bestOrder; i++) {
    writer.writeSignedBits(samples[i], bps);
  }

  writer.writeBits(codingMethod, 2);
  writer.writeBits(p, 4);

  for (let partIdx = 0; partIdx < numPartitions; partIdx++) {
    const startIdx = partIdx === 0 ? bestOrder : partIdx * partLen;
    const endIdx = (partIdx + 1) * partLen;
    const count = endIdx - startIdx;

    let sumU = 0;
    for (let i = startIdx; i < endIdx; i++) {
      sumU += uScratch[i];
    }
    const meanU = sumU / count;
    const kEst =
      meanU > 1.5
        ? Math.min(maxParam, Math.max(0, Math.floor(Math.log2(meanU * 0.693))))
        : 0;
    const kMin = Math.max(0, kEst - 3);
    const kMax = Math.min(maxParam, kEst + 1);

    let bestK = kEst;
    let bestBits = Infinity;
    for (let k = kMin; k <= kMax; k++) {
      let totalBits = paramBits + count * (1 + k);
      for (let i = startIdx; i < endIdx; i++) {
        totalBits += uScratch[i] >>> k;
        if (totalBits >= bestBits) break;
      }
      if (totalBits < bestBits) {
        bestBits = totalBits;
        bestK = k;
      }
    }

    writer.writeBits(bestK, paramBits);
    const lowMask = (1 << bestK) - 1;
    if (bestK > 0) {
      for (let i = startIdx; i < endIdx; i++) {
        const u = uScratch[i];
        writer.writeUnaryZerosAndOne(u >>> bestK);
        writer.writeBits(u & lowMask, bestK);
      }
    } else {
      for (let i = startIdx; i < endIdx; i++) {
        writer.writeUnaryZerosAndOne(uScratch[i]);
      }
    }
  }
}

export function encodePcmToFlacArrayBuffer(
  leftPcm16: Int16Array,
  rightPcm16: Int16Array,
  sampleRate: number
): ArrayBuffer {
  const totalSamples = leftPcm16.length;
  const maxBlockSize = 4096;
  const writer = new BitWriter(totalSamples * 2 + 4096);

  // 1. fLaC stream marker
  writer.writeByte(0x66);
  writer.writeByte(0x4c);
  writer.writeByte(0x61);
  writer.writeByte(0x43);

  // 2. STREAMINFO metadata block (last = 1, type = 0, len = 34)
  writer.writeByte(0x80);
  writer.writeByte(0x00);
  writer.writeByte(0x00);
  writer.writeByte(0x22);

  writer.writeBits(maxBlockSize, 16);
  writer.writeBits(maxBlockSize, 16);
  writer.writeBits(0, 24);
  writer.writeBits(0, 24);

  writer.writeBits(sampleRate, 20);
  writer.writeBits(1, 3);
  writer.writeBits(15, 5);

  const totalHi = Math.floor(totalSamples / 0x100000000);
  const totalLo = totalSamples >>> 0;
  writer.writeBits(totalHi, 4);
  writer.writeBits(totalLo >>> 16, 16);
  writer.writeBits(totalLo & 0xffff, 16);

  for (let i = 0; i < 16; i++) {
    writer.writeByte(0);
  }

  const lBuf = new Int32Array(maxBlockSize);
  const rBuf = new Int32Array(maxBlockSize);
  const midBuf = new Int32Array(maxBlockSize);
  const sideBuf = new Int32Array(maxBlockSize);
  const resScratch = Array.from({ length: 5 }, () => new Int32Array(maxBlockSize));
  const uScratch = new Uint32Array(maxBlockSize);

  let frameIndex = 0;
  for (let offset = 0; offset < totalSamples; offset += maxBlockSize) {
    const blockSize = Math.min(maxBlockSize, totalSamples - offset);

    let deltaIndep = 0;
    let deltaMidSide = 0;
    let prevL = 0;
    let prevR = 0;
    let prevM = 0;
    let prevS = 0;

    for (let i = 0; i < blockSize; i++) {
      const l = leftPcm16[offset + i];
      const r = rightPcm16[offset + i];
      const m = (l + r) >> 1;
      const s = l - r;

      lBuf[i] = l;
      rBuf[i] = r;
      midBuf[i] = m;
      sideBuf[i] = s;

      if (i > 0) {
        const dl = l - prevL;
        const dr = r - prevR;
        const dm = m - prevM;
        const ds = s - prevS;
        deltaIndep += (dl < 0 ? -dl : dl) + (dr < 0 ? -dr : dr);
        deltaMidSide += (dm < 0 ? -dm : dm) + (ds < 0 ? -ds : ds);
      }
      prevL = l;
      prevR = r;
      prevM = m;
      prevS = s;
    }

    const useMidSide = deltaMidSide < deltaIndep * 0.96;
    const frameStart = writer.bytePos;

    writer.writeByte(0xff);
    writer.writeByte(0xf8);

    const bsCode = blockSize === 4096 ? 0x0c : 0x07;
    const srCode =
      sampleRate === 44100 ? 0x09 : sampleRate === 48000 ? 0x0a : 0x00;
    writer.writeByte((bsCode << 4) | srCode);

    const chAssign = useMidSide ? 0x0a : 0x01;
    writer.writeByte((chAssign << 4) | (0x04 << 1) | 0);

    writer.writeUtf8Uint(frameIndex);

    if (bsCode === 0x07) {
      writer.writeBits(blockSize - 1, 16);
    }

    const crc8 = computeCrc8(writer.buf, frameStart, writer.bytePos);
    writer.writeByte(crc8);

    if (useMidSide) {
      encodeFixedSubframe(writer, midBuf, blockSize, 16, resScratch, uScratch);
      encodeFixedSubframe(writer, sideBuf, blockSize, 17, resScratch, uScratch);
    } else {
      encodeFixedSubframe(writer, lBuf, blockSize, 16, resScratch, uScratch);
      encodeFixedSubframe(writer, rBuf, blockSize, 16, resScratch, uScratch);
    }

    writer.alignToByte();

    const crc16 = computeCrc16(writer.buf, frameStart, writer.bytePos);
    writer.writeByte((crc16 >>> 8) & 0xff);
    writer.writeByte(crc16 & 0xff);

    frameIndex++;
  }

  return writer.buf.buffer.slice(0, writer.bytePos);
}
