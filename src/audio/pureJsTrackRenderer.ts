import {
  buildMelodySequence,
  CHORD_PROGRESSIONS,
} from "../data/presets";
import {
  ArrangementStructure,
  AudioExportFormat,
  ExportMode,
  MelodyDensity,
  PreviewInstrumentId,
  RhythmStyle,
  StudioFinish,
  SynthParams,
  SynthTimbreId,
} from "../types/solaris";

export type PureJsSection = "A" | "B" | "climax" | "bridge";

export type PureJsDrumHitId =
  | "rock-kick"
  | "rock-snare"
  | "rock-snare-fill"
  | "rock-snare-ghost"
  | "elec-kick"
  | "elec-clap"
  | "lofi-kick"
  | "lofi-snare"
  | "lofi-ghost"
  | "orch-timp-a"
  | "orch-timp-b"
  | "orch-cym"
  | "orch-roll"
  | "hat-elec-open"
  | "hat-elec-closed"
  | "hat-lofi"
  | "hat-rock-down"
  | "hat-rock-up"
  | "hat-rock-crash";

export interface PureJsPcmRenderResult {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  exportMode: ExportMode;
  exportFormat: AudioExportFormat;
  actualDurationSeconds: number;
}

const TABLE_SIZE = 2048;

function buildWavetable(harmonics: number[]): Float32Array {
  const table = new Float32Array(TABLE_SIZE);
  for (let i = 0; i < TABLE_SIZE; i++) {
    const phase = (i / TABLE_SIZE) * Math.PI * 2;
    let sum = 0;
    for (let h = 1; h < harmonics.length; h++) {
      if (harmonics[h] !== 0) {
        sum += harmonics[h] * Math.sin(phase * h);
      }
    }
    table[i] = sum;
  }
  let maxAbs = 0;
  for (let i = 0; i < TABLE_SIZE; i++) {
    const a = Math.abs(table[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 1e-6) {
    const inv = 1 / maxAbs;
    for (let i = 0; i < TABLE_SIZE; i++) table[i] *= inv;
  }
  return table;
}

const WAVETABLES = (() => {
  const sawHarmonics = new Array<number>(17).fill(0);
  for (let k = 1; k <= 16; k++) {
    const w = Math.cos(((k - 1) * Math.PI) / 32);
    sawHarmonics[k] = (w * w) / k;
  }
  const triHarmonics = new Array<number>(12).fill(0);
  for (let k = 1; k <= 11; k += 2) {
    const sign = ((k - 1) / 2) % 2 === 0 ? 1 : -1;
    triHarmonics[k] = sign / (k * k);
  }
  return {
    sine: buildWavetable([0, 1]),
    triangle: buildWavetable(triHarmonics),
    warmSaw: buildWavetable(sawHarmonics),
    warmViolin: buildWavetable([
      0, 1.0, 0.72, 0.48, 0.28, 0.16, 0.11, 0.065, 0.035, 0.018,
    ]),
    acousticWood: buildWavetable([
      0, 1.0, 0.56, 0.27, 0.14, 0.075, 0.035, 0.015,
    ]),
    warmOrgan: buildWavetable([0, 1.0, 0.52, 0.34, 0.16, 0.07]),
    cleanGuitarOpen: buildWavetable([0, 1.0, 0.24, 0.08]),
    cleanGuitarMute: buildWavetable([0, 1.0, 0.14, 0.05]),
    cleanGuitarLead: buildWavetable([0, 1.0, 0.24, 0.14]),
    pianoTone: buildWavetable([0, 1.0, 0.48, 0.22, 0.11, 0.055, 0.025]),
    fluteTone: buildWavetable([0, 1.0, 0.13]),
    bassTone: buildWavetable([0, 1.0, 0.32, 0.08]),
  };
})();

function sampleTable(table: Float32Array, phaseNorm: number): number {
  const p =
    phaseNorm >= 0
      ? phaseNorm - Math.floor(phaseNorm)
      : ((phaseNorm % 1) + 1) % 1;
  const fIdx = p * TABLE_SIZE;
  const idx = Math.floor(fIdx);
  const i0 = idx & (TABLE_SIZE - 1);
  const i1 = (i0 + 1) & (TABLE_SIZE - 1);
  const frac = fIdx - idx;
  return table[i0] + frac * (table[i1] - table[i0]);
}

function getSection(
  barIndex: number,
  structure: ArrangementStructure = "crescendo"
): PureJsSection {
  if (structure === "steady") {
    return Math.floor(barIndex / 4) % 2 === 0 ? "B" : "A";
  }
  const cycle = Math.floor(barIndex / 4) % 4;
  if (structure === "epic-finale") {
    if (cycle === 1) return "bridge";
    if (cycle >= 2) return "climax";
    return "A";
  }
  if (cycle === 1) return "B";
  if (cycle === 2) return "climax";
  if (cycle === 3) return "bridge";
  return "A";
}

function isAudible(id: PreviewInstrumentId, params: SynthParams): boolean {
  const muted = params.mutedInstruments ?? [];
  if (muted.includes(id)) return false;
  const soloed = params.soloedInstruments ?? [];
  if (soloed.length > 0 && !soloed.includes(id)) return false;
  return true;
}

function effGain(
  id: PreviewInstrumentId,
  rawGain: number,
  params: SynthParams
): number {
  return isAudible(id, params) && Number.isFinite(rawGain) ? rawGain : 0;
}

function normalizeRegister(freq: number, minHz: number, maxHz: number): number {
  if (!Number.isFinite(freq) || freq <= 0) return minHz;
  let f = freq;
  for (let guard = 0; guard < 16 && f < minHz; guard++) f *= 2;
  for (let guard = 0; guard < 16 && f > maxHz; guard++) f /= 2;
  return f;
}

function panGains(pan: number): [number, number] {
  const clamped = Math.max(-1, Math.min(1, pan));
  const angle = (clamped + 1) * (Math.PI * 0.25);
  return [Math.cos(angle), Math.sin(angle)];
}

function addMonoToStereo(
  mono: Float32Array,
  startSample: number,
  gain: number,
  pan: number,
  outL: Float32Array,
  outR: Float32Array,
  delayL?: Float32Array,
  delayR?: Float32Array,
  reverbL?: Float32Array,
  reverbR?: Float32Array,
  reverbSendRatio = 1
): void {
  if (startSample >= outL.length || startSample < 0) return;
  const [pL, pR] = panGains(pan);
  const gL = gain * pL;
  const gR = gain * pR;
  const maxLen = Math.min(mono.length, outL.length - startSample);

  if (delayL && delayR && reverbL && reverbR) {
    const rL = gL * reverbSendRatio;
    const rR = gR * reverbSendRatio;
    for (let i = 0; i < maxLen; i++) {
      const s = mono[i];
      const idx = startSample + i;
      outL[idx] += s * gL;
      outR[idx] += s * gR;
      delayL[idx] += s * gL;
      delayR[idx] += s * gR;
      reverbL[idx] += s * rL;
      reverbR[idx] += s * rR;
    }
  } else if (reverbL && reverbR) {
    const rL = gL * reverbSendRatio;
    const rR = gR * reverbSendRatio;
    for (let i = 0; i < maxLen; i++) {
      const s = mono[i];
      const idx = startSample + i;
      outL[idx] += s * gL;
      outR[idx] += s * gR;
      reverbL[idx] += s * rL;
      reverbR[idx] += s * rR;
    }
  } else if (delayL && delayR) {
    for (let i = 0; i < maxLen; i++) {
      const s = mono[i];
      const idx = startSample + i;
      outL[idx] += s * gL;
      outR[idx] += s * gR;
      delayL[idx] += s * gL;
      delayR[idx] += s * gR;
    }
  } else {
    for (let i = 0; i < maxLen; i++) {
      const s = mono[i];
      const idx = startSample + i;
      outL[idx] += s * gL;
      outR[idx] += s * gR;
    }
  }
}

function getTimbreTable(
  timbre: SynthTimbreId,
  voiceIndex: number
): {
  primary: Float32Array;
  secondary: Float32Array;
  detuneSpread: number;
  subMult: number;
} {
  switch (timbre) {
    case "fm-bells":
      return {
        primary: WAVETABLES.sine,
        secondary: WAVETABLES.triangle,
        detuneSpread: 4,
        subMult: 2,
      };
    case "space-organ":
      return {
        primary: voiceIndex % 2 === 0 ? WAVETABLES.triangle : WAVETABLES.warmOrgan,
        secondary: WAVETABLES.sine,
        detuneSpread: 5,
        subMult: 1.5,
      };
    case "orbital-bass":
      return {
        primary: WAVETABLES.warmSaw,
        secondary: WAVETABLES.warmSaw,
        detuneSpread: 11,
        subMult: 0.5,
      };
    case "analog-strings":
    default:
      return {
        primary: voiceIndex % 2 === 0 ? WAVETABLES.warmSaw : WAVETABLES.triangle,
        secondary: WAVETABLES.triangle,
        detuneSpread: 8,
        subMult: 1,
      };
  }
}

export function renderPureJsPcmMix(
  params: SynthParams,
  targetDurationSeconds: number,
  exportMode: ExportMode,
  exportFormat: AudioExportFormat,
  getDrumHitPcm: (id: PureJsDrumHitId, sampleRate: number) => Float32Array
): PureJsPcmRenderResult {
  const sampleRate = exportFormat === "opus-webm" ? 48000 : 44100;
  const density: MelodyDensity = params.melodyDensity ?? "balanced";
  const structure: ArrangementStructure =
    params.arrangementStructure ?? "crescendo";
  const safeDurationTarget = Math.min(
    180,
    Math.max(4, Number.isFinite(targetDurationSeconds) ? targetDurationSeconds : 30)
  );

  const safeTempo = Number.isFinite(params.tempoBpm) ? Math.max(40, params.tempoBpm) : 72;
  const beatSec = 60 / safeTempo;
  const chordBarSec = beatSec * 8;
  const alignedDuration =
    exportMode === "seamless-loop"
      ? Math.max(
          chordBarSec * 2,
          Math.round(safeDurationTarget / chordBarSec) * chordBarSec
        )
      : safeDurationTarget;

  const tailSec = exportMode === "seamless-loop" ? 2.6 : 0;
  const totalRenderSec = alignedDuration + tailSec;
  const loopFrames = Math.max(
    sampleRate * 2,
    Math.min(sampleRate * 185, Math.floor(sampleRate * alignedDuration))
  );
  const totalFrames = Math.max(
    loopFrames,
    Math.min(sampleRate * 190, Math.floor(sampleRate * totalRenderSec))
  );

  const dryL = new Float32Array(totalFrames);
  const dryR = new Float32Array(totalFrames);

  const effPad = effGain("pad", params.synthPadMix, params);
  const effSub = effGain("sub", params.subDroneGain, params);
  const effWind = effGain("wind", params.cosmicWindGain, params);
  const effArp = effGain("arp", params.arpeggioGain, params);
  const effSonar = effGain("sonar", params.sonarPulseGain, params);
  const effGuitar = effGain("guitar", params.guitarGain, params);
  const effAcoustic = effGain("acousticGuitar", params.acousticGuitarGain, params);
  const effPiano = effGain("piano", params.pianoGain, params);
  const effViolin = effGain("violin", params.violinGain, params);
  const effBass = effGain("bass", params.bassGain, params);
  const effFlute = effGain("flute", params.fluteGain, params);
  const effDrums = effGain("drums", params.drumsGain, params);

  const hasPad = effPad > 0.01;
  const hasSub = effSub > 0.01;
  const hasWind = effWind > 0.01;
  const hasArp = effArp > 0.01;
  const hasSonar = effSonar > 0.01;
  const hasGuitar = effGuitar > 0.01;
  const hasAcoustic = effAcoustic > 0.01;
  const hasPiano = effPiano > 0.01;
  const hasViolin = effViolin > 0.01;
  const hasBass = effBass > 0.01;
  const hasFlute = effFlute > 0.01;
  const hasDrums = effDrums > 0.01;
  const hasReverb = params.reverbMix > 0.005;
  const needsDelay = hasArp || hasSonar || hasGuitar || hasPiano || hasFlute;

  const reverbSendL = hasReverb ? new Float32Array(totalFrames) : undefined;
  const reverbSendR = hasReverb ? new Float32Array(totalFrames) : undefined;
  const delaySendL = needsDelay ? new Float32Array(totalFrames) : undefined;
  const delaySendR = needsDelay ? new Float32Array(totalFrames) : undefined;

  const safeProgIndex =
    (((Number.isFinite(params.progressionIndex) ? Math.floor(params.progressionIndex) : 0) %
      CHORD_PROGRESSIONS.length) +
      CHORD_PROGRESSIONS.length) %
    CHORD_PROGRESSIONS.length;
  const prog = CHORD_PROGRESSIONS[safeProgIndex];

  // 1) Pad + Sub synthesis (sample-accurate glide across chords)
  if (hasPad || hasSub) {
    const chordFrames = Math.max(1, Math.floor(chordBarSec * sampleRate));
    const alignedFrames = Math.min(totalFrames, Math.floor(alignedDuration * sampleRate));
    const voiceCount = prog.chords[0].length;
    const padPhasesA = new Float64Array(voiceCount);
    const padPhasesB = new Float64Array(voiceCount);
    const padFreqsA = new Float64Array(voiceCount);
    const padFreqsB = new Float64Array(voiceCount);
    const padTables = prog.chords[0].map((_, idx) =>
      getTimbreTable(params.synthTimbre, idx)
    );

    const firstChord = prog.chords[0];
    const detuneDown = padTables.map((t) => Math.pow(2, -t.detuneSpread / 1200));
    const detuneUp = padTables.map((t) => Math.pow(2, t.detuneSpread / 1200));
    const targetFreqsA = new Float64Array(voiceCount);
    const targetFreqsB = new Float64Array(voiceCount);

    for (let idx = 0; idx < voiceCount; idx++) {
      const baseF =
        params.synthTimbre === "orbital-bass" && idx < 2
          ? firstChord[idx] * 0.5
          : firstChord[idx];
      const fA = baseF * detuneDown[idx];
      const fB =
        (params.synthTimbre === "space-organ"
          ? baseF * padTables[idx].subMult
          : baseF) * detuneUp[idx];
      padFreqsA[idx] = fA;
      padFreqsB[idx] = fB;
      targetFreqsA[idx] = fA;
      targetFreqsB[idx] = fB;
    }

    const subPhases = new Float64Array(3);
    const subFreqs = new Float64Array([
      firstChord[0] / 2,
      (firstChord[0] / 2) * 1.004,
      firstChord[0],
    ]);
    const targetSubFreqs = new Float64Array(subFreqs);
    let lastChordIdx = 0;

    const glideAlpha = 1 - Math.exp(-1 / (0.85 * sampleRate));
    const voiceAmp = (params.synthTimbre === "fm-bells" ? 0.09 : 0.12) * effPad * 0.24;
    const padFadeSamples = Math.floor(0.08 * sampleRate);

    let padLp = 0;
    const lpCutoff = Math.max(200, Math.min(5200, params.filterCutoff));
    const padLpAlpha = (2 * Math.PI * lpCutoff) / (2 * Math.PI * lpCutoff + sampleRate);
    let subLp = 0;
    const subLpAlpha = (2 * Math.PI * 240) / (2 * Math.PI * 240 + sampleRate);

    // Stereo spread delay buffer (17ms max)
    const spreadDelayL = new Float32Array(Math.ceil(0.012 * sampleRate));
    const spreadDelayR = new Float32Array(Math.ceil(0.018 * sampleRate));
    let spreadIdxL = 0;
    let spreadIdxR = 0;

    for (let i = 0; i < alignedFrames; i++) {
      const chordIdx = Math.floor(i / chordFrames) % prog.chords.length;
      if (chordIdx !== lastChordIdx) {
        lastChordIdx = chordIdx;
        const chord = prog.chords[chordIdx];
        for (let v = 0; v < voiceCount; v++) {
          const baseF =
            params.synthTimbre === "orbital-bass" && v < 2
              ? chord[v] * 0.5
              : chord[v];
          targetFreqsA[v] = baseF * detuneDown[v];
          targetFreqsB[v] =
            (params.synthTimbre === "space-organ"
              ? baseF * padTables[v].subMult
              : baseF) * detuneUp[v];
        }
        const rootSub = chord[0] / 2;
        targetSubFreqs[0] = rootSub;
        targetSubFreqs[1] = rootSub * 1.004;
        targetSubFreqs[2] = chord[0];
      }

      if (hasPad) {
        let sum = 0;
        for (let v = 0; v < voiceCount; v++) {
          const tbl = padTables[v];
          padFreqsA[v] += (targetFreqsA[v] - padFreqsA[v]) * glideAlpha;
          padFreqsB[v] += (targetFreqsB[v] - padFreqsB[v]) * glideAlpha;
          padPhasesA[v] += padFreqsA[v] / sampleRate;
          padPhasesB[v] += padFreqsB[v] / sampleRate;
          sum +=
            sampleTable(tbl.primary, padPhasesA[v]) +
            sampleTable(tbl.secondary, padPhasesB[v]);
        }

        const fadeMult =
          exportMode === "seamless-loop" && i > alignedFrames - padFadeSamples
            ? Math.max(0, (alignedFrames - i) / padFadeSamples)
            : 1;
        const dryPad = sum * voiceAmp * fadeMult;
        padLp += padLpAlpha * (dryPad - padLp);

        const dL = spreadDelayL[spreadIdxL];
        const dR = spreadDelayR[spreadIdxR];
        spreadDelayL[spreadIdxL] = padLp;
        spreadDelayR[spreadIdxR] = padLp;
        spreadIdxL = (spreadIdxL + 1) % spreadDelayL.length;
        spreadIdxR = (spreadIdxR + 1) % spreadDelayR.length;

        const outPadL = padLp * 0.78 + dL * 0.25;
        const outPadR = padLp * 0.78 + dR * 0.25;
        dryL[i] += outPadL;
        dryR[i] += outPadR;
        if (reverbSendL && reverbSendR) {
          reverbSendL[i] += outPadL;
          reverbSendR[i] += outPadR;
        }
      }

      if (hasSub) {
        subFreqs[0] += (targetSubFreqs[0] - subFreqs[0]) * glideAlpha;
        subFreqs[1] += (targetSubFreqs[1] - subFreqs[1]) * glideAlpha;
        subFreqs[2] += (targetSubFreqs[2] - subFreqs[2]) * glideAlpha;

        subPhases[0] += subFreqs[0] / sampleRate;
        subPhases[1] += subFreqs[1] / sampleRate;
        subPhases[2] += subFreqs[2] / sampleRate;

        const rawSub =
          (Math.sin(subPhases[0] * Math.PI * 2) * 0.42 +
            Math.sin(subPhases[1] * Math.PI * 2) * 0.42 +
            sampleTable(WAVETABLES.triangle, subPhases[2]) * 0.22) *
          effSub *
          0.26;
        subLp += subLpAlpha * (rawSub - subLp);
        const fadeMult =
          exportMode === "seamless-loop" && i > alignedFrames - padFadeSamples
            ? Math.max(0, (alignedFrames - i) / padFadeSamples)
            : 1;
        const val = subLp * fadeMult;
        dryL[i] += val;
        dryR[i] += val;
        if (reverbSendL && reverbSendR) {
          reverbSendL[i] += val;
          reverbSendR[i] += val;
        }
      }
    }
  }

  // 2) Cosmic wind
  if (hasWind) {
    const alignedFrames = Math.min(totalFrames, Math.floor(alignedDuration * sampleRate));
    const windFadeSamples = Math.floor(0.1 * sampleRate);
    let rng = 0x243f6a88 | 0;
    let brown = 0;
    let bpLp = 0;
    let bpHp = 0;
    let prevIn = 0;
    const windGain = effWind * 0.18;
    const lpAlpha = (2 * Math.PI * 720) / (2 * Math.PI * 720 + sampleRate);
    const hpAlpha = 1 / (1 + (2 * Math.PI * 220) / sampleRate);

    for (let i = 0; i < alignedFrames; i++) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const white = rng * 4.656612873077393e-10;
      brown = (brown + 0.025 * white) / 1.025;
      const sig = brown * 2.8;
      bpLp += lpAlpha * (sig - bpLp);
      bpHp = hpAlpha * (bpHp + bpLp - prevIn);
      prevIn = bpLp;

      const fadeMult =
        exportMode === "seamless-loop" && i > alignedFrames - windFadeSamples
          ? Math.max(0, (alignedFrames - i) / windFadeSamples)
          : 1;
      const pan = Math.sin((2 * Math.PI * 0.045 * i) / sampleRate) * 0.65;
      const [gL, gR] = panGains(pan);
      const v = bpHp * windGain * fadeMult;
      dryL[i] += v * gL;
      dryR[i] += v * gR;
      if (reverbSendL && reverbSendR) {
        reverbSendL[i] += v * gL;
        reverbSendR[i] += v * gR;
      }
    }
  }

  // Note synthesis cache for fast polyphonic grid scheduling
  const noteCache = new Map<string, Float32Array>();
  const getCachedNote = (
    key: string,
    synth: () => Float32Array
  ): Float32Array => {
    const existing = noteCache.get(key);
    if (existing) return existing;
    const created = synth();
    noteCache.set(key, created);
    return created;
  };

  const renderArpNote = (freq: number, isBell: boolean): Float32Array => {
    const fKey = Math.round(freq * 10);
    return getCachedNote(`arp:${isBell ? 1 : 0}:${fKey}`, () => {
      const len = Math.floor(sampleRate * 1.48);
      const buf = new Float32Array(len);
      const peak = isBell ? 0.28 : 0.22;
      const modMult = isBell ? 3.5 : 2.0;
      const modPeak = isBell ? 180 : 35;
      let carrierPhase = 0;
      let modPhase = 0;
      const table = isBell ? WAVETABLES.sine : WAVETABLES.triangle;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const modIdx = t < 0.8 ? modPeak * Math.exp(-t * 6.5) : 1;
        modPhase += (freq * modMult) / sampleRate;
        const mod = Math.sin(modPhase * Math.PI * 2) * modIdx;
        carrierPhase += (freq + mod) / sampleRate;
        const env =
          t < 0.03
            ? (t / 0.03) * peak
            : peak * Math.exp(-((t - 0.03) * 5.4) / 1.42);
        buf[i] = sampleTable(table, carrierPhase) * env;
      }
      return buf;
    });
  };

  const renderGuitarHit = (
    rawFreq: number,
    kind: "power-chord" | "palm-mute" | "lead"
  ): Float32Array => {
    const rootFreq =
      kind === "lead"
        ? normalizeRegister(rawFreq, 240, 520)
        : normalizeRegister(rawFreq, 92, 185);
    const fKey = Math.round(rootFreq * 10);
    return getCachedNote(`gtr:${kind}:${fKey}`, () => {
      const strings =
        kind === "power-chord"
          ? [
              { f: rootFreq, delay: 0, level: 0.28, dur: 1.05, style: "open" as const },
              { f: rootFreq * 1.498, delay: 0.012, level: 0.22, dur: 0.95, style: "open" as const },
              { f: rootFreq * 2, delay: 0.024, level: 0.16, dur: 0.85, style: "open" as const },
            ]
          : kind === "palm-mute"
            ? [
                { f: rootFreq, delay: 0, level: 0.25, dur: 0.24, style: "mute" as const },
                { f: rootFreq * 1.498, delay: 0.006, level: 0.17, dur: 0.22, style: "mute" as const },
              ]
            : [{ f: rootFreq, delay: 0, level: 0.34, dur: 1.08, style: "lead" as const }];

      const totalSec = kind === "palm-mute" ? 0.3 : 1.12;
      const len = Math.floor(sampleRate * totalSec);
      const buf = new Float32Array(len);
      const peakCutoff =
        kind === "palm-mute"
          ? Math.min(1150, rootFreq * 3.8)
          : kind === "lead"
            ? Math.min(2900, rootFreq * 5.2)
            : Math.min(2300, rootFreq * 4.5);
      const tailCutoff = Math.max(260, rootFreq * 1.45);
      const filterDecay = kind === "palm-mute" ? 0.2 : 0.55;

      for (const s of strings) {
        const start = Math.floor(s.delay * sampleRate);
        const sLen = Math.min(len - start, Math.floor(s.dur * sampleRate));
        const tbl =
          s.style === "mute"
            ? WAVETABLES.cleanGuitarMute
            : s.style === "lead"
              ? WAVETABLES.cleanGuitarLead
              : WAVETABLES.cleanGuitarOpen;
        const atk = s.style === "mute" ? 0.006 : 0.01;
        let phase = 0;
        for (let i = 0; i < sLen; i++) {
          const t = i / sampleRate;
          phase += s.f / sampleRate;
          const env =
            t < atk
              ? (t / atk) * s.level
              : s.level * Math.exp(-((t - atk) * 4.5) / Math.max(0.05, s.dur - atk));
          buf[start + i] += sampleTable(tbl, phase) * env;
        }
      }

      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const frac = Math.min(1, t / filterDecay);
        const cutoff =
          peakCutoff * Math.pow(tailCutoff / peakCutoff, frac);
        const alpha = (2 * Math.PI * cutoff) / (2 * Math.PI * cutoff + sampleRate);
        lp += alpha * (buf[i] - lp);
        buf[i] = lp * 0.85;
      }
      return buf;
    });
  };

  const renderAcousticNote = (freq: number): Float32Array => {
    const fKey = Math.round(freq * 10);
    return getCachedNote(`ac:${fKey}`, () => {
      const dur = 1.9;
      const len = Math.floor(sampleRate * dur);
      const buf = new Float32Array(len);
      const peakCutoff = Math.min(2400, freq * 5.4);
      const tailCutoff = Math.max(300, freq * 1.45);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        phase += freq / sampleRate;
        const env =
          t < 0.008
            ? (t / 0.008) * 0.34
            : 0.34 * Math.exp(-((t - 0.008) * 4.2) / (dur - 0.008));
        const raw = sampleTable(WAVETABLES.acousticWood, phase) * env;
        const frac = Math.min(1, t / 0.34);
        const cutoff = peakCutoff * Math.pow(tailCutoff / peakCutoff, frac);
        const alpha = (2 * Math.PI * cutoff) / (2 * Math.PI * cutoff + sampleRate);
        lp += alpha * (raw - lp);
        buf[i] = lp;
      }
      return buf;
    });
  };

  const renderPianoNote = (freq: number): Float32Array => {
    const fKey = Math.round(freq * 10);
    return getCachedNote(`pn:${fKey}`, () => {
      const decaySec = Math.max(1.5, Math.min(2.6, 2.45 - (freq - 220) * 0.0012));
      const len = Math.floor(sampleRate * decaySec);
      const buf = new Float32Array(len);
      const lpAlpha = (2 * Math.PI * 3400) / (2 * Math.PI * 3400 + sampleRate);
      let pFund = 0;
      let pOct = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        pFund += freq / sampleRate;
        pOct += (freq * 2.0014) / sampleRate;
        const overtoneEnv = 0.24 * Math.exp(-t * 3.5);
        const env =
          t < 0.01
            ? (t / 0.01) * 0.25
            : 0.25 * Math.exp(-((t - 0.01) * 4.1) / (decaySec - 0.01));
        const raw =
          (sampleTable(WAVETABLES.pianoTone, pFund) +
            Math.sin(pOct * Math.PI * 2) * overtoneEnv) *
          env;
        lp += lpAlpha * (raw - lp);
        buf[i] = lp;
      }
      return buf;
    });
  };

  const renderBassNote = (rawFreq: number, durSec: number): Float32Array => {
    const freq = normalizeRegister(rawFreq, 46, 104);
    const safeDur = Math.max(0.22, durSec);
    const dBucket = Math.round(safeDur * 10);
    return getCachedNote(`bs:${Math.round(freq * 10)}:${dBucket}`, () => {
      const len = Math.floor(sampleRate * safeDur);
      const buf = new Float32Array(len);
      const sweepDur = Math.min(0.36, safeDur);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        phase += freq / sampleRate;
        const env =
          t < 0.012
            ? (t / 0.012) * 0.48
            : 0.48 * Math.exp(-((t - 0.012) * 3.2) / Math.max(0.05, safeDur - 0.012));
        const raw = sampleTable(WAVETABLES.bassTone, phase) * env;
        const frac = Math.min(1, t / sweepDur);
        const cutoff = 680 * Math.pow(185 / 680, frac);
        const alpha = (2 * Math.PI * cutoff) / (2 * Math.PI * cutoff + sampleRate);
        lp += alpha * (raw - lp);
        buf[i] = lp;
      }
      return buf;
    });
  };

  const renderViolinNote = (freq: number, durSec: number): Float32Array => {
    const safeDur = Math.max(1.0, durSec);
    const dBucket = Math.round(safeDur * 8);
    return getCachedNote(`vl:${Math.round(freq * 10)}:${dBucket}`, () => {
      const len = Math.floor(sampleRate * safeDur);
      const buf = new Float32Array(len);
      const atkSec = Math.min(0.36, safeDur * 0.34);
      const relStart = Math.max(atkSec + 0.05, safeDur - 0.34);
      const lpAlpha = (2 * Math.PI * 2250) / (2 * Math.PI * 2250 + sampleRate);
      let pBow = 0;
      let pWarm = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const vibDepth = 0.4 + Math.min(1, t / Math.min(0.55, safeDur * 0.42)) * 4.4;
        const vib = Math.sin(2 * Math.PI * 5.2 * t) * vibDepth;
        const fSlide = t < 0.048 ? freq * (0.996 + (0.004 * t) / 0.048) : freq;
        pBow += (fSlide + vib) / sampleRate;
        pWarm += (freq * 1.0018 + vib) / sampleRate;
        let env = 0.18;
        if (t < atkSec) env = (t / atkSec) * 0.21;
        else if (t < relStart)
          env = 0.21 - ((t - atkSec) / (relStart - atkSec)) * 0.03;
        else env = 0.18 * Math.max(0, 1 - (t - relStart) / Math.max(0.05, safeDur - relStart));
        const raw =
          (sampleTable(WAVETABLES.warmViolin, pBow) +
            sampleTable(WAVETABLES.triangle, pWarm) * 0.52) *
          env;
        lp += lpAlpha * (raw - lp);
        buf[i] = lp;
      }
      return buf;
    });
  };

  const renderFluteNote = (rawFreq: number, durSec: number): Float32Array => {
    const fluteFreq = normalizeRegister(rawFreq, 392, 988);
    const safeDur = Math.max(0.35, durSec);
    const dBucket = Math.round(safeDur * 8);
    return getCachedNote(`fl:${Math.round(fluteFreq * 10)}:${dBucket}`, () => {
      const len = Math.floor(sampleRate * safeDur);
      const buf = new Float32Array(len);
      const lpAlpha = (2 * Math.PI * 3200) / (2 * Math.PI * 3200 + sampleRate);
      let phase = 0;
      let lp = 0;
      let rng = 0x4b1d2f91 | 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const vibDepth = 0.4 + Math.min(1, t / (safeDur * 0.4)) * 3.0;
        const vib = Math.sin(2 * Math.PI * 5.1 * t) * vibDepth;
        const fSlide =
          t < 0.038 ? fluteFreq * (0.986 + (0.014 * t) / 0.038) : fluteFreq;
        phase += (fSlide + vib) / sampleRate;

        let env = 0.24;
        if (t < 0.075) env = (t / 0.075) * 0.28;
        else if (t > safeDur * 0.68)
          env = 0.24 * Math.max(0, 1 - (t - safeDur * 0.68) / (safeDur * 0.32));

        let breath = 0;
        if (t < 0.2) {
          rng ^= rng << 13;
          rng ^= rng >>> 17;
          rng ^= rng << 5;
          const n = rng * 4.656612873077393e-10;
          const bEnv = t < 0.028 ? (t / 0.028) * 0.068 : 0.068 * Math.exp(-(t - 0.028) * 14);
          breath = n * bEnv;
        }

        const raw = sampleTable(WAVETABLES.fluteTone, phase) * env + breath;
        lp += lpAlpha * (raw - lp);
        buf[i] = lp;
      }
      return buf;
    });
  };

  const renderSonarPulse = (freq: number): Float32Array => {
    return getCachedNote(`sn:${Math.round(freq * 10)}`, () => {
      const len = Math.floor(sampleRate * 2.8);
      const buf = new Float32Array(len);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const f = freq * (1.5 - 0.01 * Math.min(1, t / 2.4));
        phase += f / sampleRate;
        const env =
          t < 0.06
            ? (t / 0.06) * 0.22
            : 0.22 * Math.exp(-((t - 0.06) * 5.4) / 2.74);
        buf[i] = Math.sin(phase * Math.PI * 2) * env;
      }
      return buf;
    });
  };

  // 3) Grid & Melodic Instruments
  const eighthSec = beatSec / 2;
  const stopGridAt =
    exportMode === "cinematic"
      ? structure === "steady"
        ? alignedDuration - 1.2
        : structure === "epic-finale"
          ? alignedDuration - 3.2
          : alignedDuration - 2.4
      : alignedDuration - 0.25;

  if (hasArp) {
    const seq = buildMelodySequence(
      safeProgIndex,
      params.arpPatternMode,
      params.melodySeed
    );
    const isBell = params.synthTimbre === "fm-bells";
    const arpGain = effArp * 0.28;
    let arpIdx = 0;
    let arpStep = 0;

    for (let t = 0.15; t < stopGridAt; t += eighthSec) {
      const section = getSection(Math.floor(arpStep / 8), structure);
      const curStep = arpStep++;
      if (density === "minimal" && curStep % 2 === 1) continue;
      if (density === "balanced" && section === "bridge" && curStep % 2 === 1)
        continue;

      const note = seq[arpIdx % seq.length];
      const arpFreq =
        (section === "climax" || (density === "rich" && curStep % 4 === 0)) &&
        curStep % 2 === 0 &&
        note.freq * 2 <= 2100
          ? note.freq * 2
          : note.freq;
      const panVal = Math.sin(arpIdx * 0.85) * 0.52;
      arpIdx++;

      addMonoToStereo(
        renderArpNote(arpFreq, isBell),
        Math.floor(t * sampleRate),
        arpGain,
        panVal,
        dryL,
        dryR,
        delaySendL,
        delaySendR
      );
    }
  }

  const hasGrid =
    hasGuitar ||
    hasAcoustic ||
    hasPiano ||
    hasBass ||
    hasViolin ||
    hasFlute ||
    hasDrums;

  if (hasGrid) {
    const acousticOffsets: Record<number, number> = { 1: 1, 3: 2, 4: 4, 7: 3 };
    let gridStep = 0;

    const triggerDrum = (
      id: PureJsDrumHitId,
      rawTime: number,
      vel: number
    ) => {
      const idx = Math.floor(rawTime * sampleRate);
      addMonoToStereo(
        getDrumHitPcm(id, sampleRate),
        idx,
        effDrums * 0.48 * vel,
        0,
        dryL,
        dryR,
        undefined,
        undefined,
        reverbSendL,
        reverbSendR,
        0.2
      );
    };

    for (let t = 0.05; t < stopGridAt; t += eighthSec) {
      const stepInBar = gridStep % 8;
      const barIndex = Math.floor(gridStep / 8);
      const section = getSection(barIndex, structure);
      const activeChordIdx = Math.floor(t / chordBarSec) % prog.chords.length;
      const activeChord = prog.chords[activeChordIdx];
      const useStagedEntry = exportMode === "cinematic" && structure !== "steady";

      if (hasGuitar && t >= (useStagedEntry ? chordBarSec * 0.5 : 0)) {
        const rootFreq = activeChord[0];
        if (section === "bridge" && barIndex % 4 < 2) {
          if (stepInBar === 0 || stepInBar === 4) {
            addMonoToStereo(
              renderGuitarHit(rootFreq, "palm-mute"),
              Math.floor(t * sampleRate),
              effGuitar * 0.32,
              stepInBar === 0 ? -0.16 : 0.16,
              dryL,
              dryR,
              delaySendL,
              delaySendR,
              reverbSendL,
              reverbSendR
            );
          }
        } else if (stepInBar === 0 || stepInBar === 4) {
          addMonoToStereo(
            renderGuitarHit(rootFreq, "power-chord"),
            Math.floor(t * sampleRate),
            effGuitar * 0.32,
            stepInBar === 0 ? -0.2 : 0.2,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        } else if (stepInBar === 2 || (stepInBar === 5 && density !== "minimal")) {
          addMonoToStereo(
            renderGuitarHit(rootFreq, "palm-mute"),
            Math.floor(t * sampleRate),
            effGuitar * 0.32,
            -0.12,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        } else if (
          (stepInBar === 6 && density !== "minimal") ||
          ((section === "climax" || density === "rich") &&
            stepInBar === 7 &&
            barIndex % 2 === 1)
        ) {
          const leadNote =
            prog.scalePool[
              (stepInBar + params.melodySeed + barIndex) % prog.scalePool.length
            ];
          addMonoToStereo(
            renderGuitarHit(leadNote.freq, "lead"),
            Math.floor(t * sampleRate),
            effGuitar * 0.32,
            0.22,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        }
      }

      if (hasAcoustic && !(density === "minimal" && stepInBar === 7)) {
        const noteIdx =
          (section === "climax" || density === "rich") && stepInBar === 6
            ? 0
            : acousticOffsets[stepInBar];
        if (noteIdx !== undefined) {
          const mult = stepInBar === 6 ? 4 : 2;
          const freq = activeChord[noteIdx % activeChord.length] * mult;
          addMonoToStereo(
            renderAcousticNote(freq),
            Math.floor(t * sampleRate),
            effAcoustic * 0.4,
            stepInBar === 6 ? -0.25 : 0.22,
            dryL,
            dryR,
            undefined,
            undefined,
            reverbSendL,
            reverbSendR
          );
        }
      }

      if (hasPiano) {
        if (stepInBar === 0) {
          const notes =
            section === "climax" || section === "B" || density === "rich"
              ? [
                  activeChord[0] * 2,
                  activeChord[2] * 2,
                  activeChord[3] * 2,
                  activeChord[4] * 2,
                ]
              : [activeChord[0] * 2, activeChord[2] * 2, activeChord[3] * 2];
          notes.forEach((f, idx) => {
            addMonoToStereo(
              renderPianoNote(f),
              Math.floor((t + idx * 0.025) * sampleRate),
              effPiano * 0.38,
              -0.2 + idx * 0.14,
              dryL,
              dryR,
              delaySendL,
              delaySendR,
              reverbSendL,
              reverbSendR
            );
          });
        } else if (stepInBar === 4 && !(section === "bridge" && barIndex % 4 < 2)) {
          addMonoToStereo(
            renderPianoNote(activeChord[section === "B" ? 3 : 4] * 2),
            Math.floor(t * sampleRate),
            effPiano * 0.38,
            0.15,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        } else if (density === "rich" && stepInBar === 6) {
          addMonoToStereo(
            renderPianoNote(activeChord[2] * 4),
            Math.floor(t * sampleRate),
            effPiano * 0.38,
            -0.18,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        }
      }

      if (
        hasBass &&
        (stepInBar === 0 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6) &&
        !(density === "minimal" && stepInBar !== 0 && stepInBar !== 4) &&
        !(section === "bridge" && barIndex % 4 < 2 && stepInBar !== 0)
      ) {
        if (t >= (useStagedEntry ? chordBarSec * 0.25 : 0)) {
          const freq =
            stepInBar === 0 || stepInBar === 4
              ? activeChord[0]
              : stepInBar === 3
                ? activeChord[section === "B" || section === "climax" ? 2 : 1]
                : activeChord[0] * 2;
          const dur =
            section === "bridge" && barIndex % 4 < 2
              ? eighthSec * 3.4
              : stepInBar === 3 || stepInBar === 6
                ? eighthSec * 0.9
                : eighthSec * 1.85;
          addMonoToStereo(
            renderBassNote(freq, dur),
            Math.floor(t * sampleRate),
            effBass * 0.42,
            0,
            dryL,
            dryR
          );
        }
      }

      if (
        hasViolin &&
        (stepInBar === 0 || (stepInBar === 4 && density !== "minimal"))
      ) {
        const suppressed =
          density !== "rich" &&
          hasFlute &&
          (((section === "A" || section === "B") && barIndex % 2 === 1) ||
            (section === "bridge" && barIndex % 4 < 2));
        if (t >= (useStagedEntry ? chordBarSec * 0.25 : 0) && !suppressed) {
          const phraseIdx = Math.floor(gridStep / 4);
          const note =
            prog.scalePool[
              (phraseIdx * 2 + params.melodySeed) % prog.scalePool.length
            ];
          const freq =
            (section === "climax" || density === "rich") && note.freq * 1.5 <= 1180
              ? note.freq * 1.5
              : note.freq;
          const maxDur = Math.max(
            0.9,
            Math.min(eighthSec * 3.8, alignedDuration - t - 0.1)
          );
          addMonoToStereo(
            renderViolinNote(freq, maxDur),
            Math.floor(t * sampleRate),
            effViolin * 0.34,
            -0.2,
            dryL,
            dryR,
            undefined,
            undefined,
            reverbSendL,
            reverbSendR
          );
        }
      }

      if (
        hasFlute &&
        (stepInBar === 2 || (stepInBar === 6 && density !== "minimal"))
      ) {
        const suppressed =
          density !== "rich" &&
          hasViolin &&
          (section === "A" || section === "B") &&
          barIndex % 2 === 0;
        if (!suppressed) {
          const phraseIdx = Math.floor(gridStep / 4);
          const offset = section === "climax" ? 2 : section === "B" ? 1 : 0;
          const note =
            prog.scalePool[
              (phraseIdx * 3 + 1 + offset + params.melodySeed) %
                prog.scalePool.length
            ];
          const targetDur = eighthSec * (section === "bridge" ? 3.0 : 2.4);
          const maxDur = Math.max(
            0.45,
            Math.min(targetDur, alignedDuration - t - 0.1)
          );
          addMonoToStereo(
            renderFluteNote(note.freq, maxDur),
            Math.floor(t * sampleRate),
            effFlute * 0.34,
            0.24,
            dryL,
            dryR,
            delaySendL,
            delaySendR,
            reverbSendL,
            reverbSendR
          );
        }
      }

      if (hasDrums && !(density === "minimal" && stepInBar % 2 === 1)) {
        if (t >= (useStagedEntry ? chordBarSec * 0.5 : 0)) {
          const style: RhythmStyle = params.rhythmStyle;
          const barInSection = barIndex % 4;
          if (
            !(
              section === "bridge" &&
              barInSection < 2 &&
              stepInBar !== 0 &&
              stepInBar !== 4 &&
              stepInBar % 2 !== 0
            )
          ) {
            const swingDelay =
              stepInBar % 2 === 1
                ? style === "lofi"
                  ? 0.011
                  : style === "orchestral"
                    ? 0.003
                    : 0.005
                : 0;
            const drumTime = t + swingDelay;
            const secBoost =
              section === "climax"
                ? 1.08
                : section === "bridge" && barInSection < 2
                  ? 0.78
                  : 1.0;
            const grooveVel =
              (stepInBar === 0
                ? 1.0
                : stepInBar === 4
                  ? 0.94
                  : stepInBar % 2 === 0
                    ? 0.88
                    : 0.76) * secBoost;

            if (style === "electronic") {
              if (stepInBar % 2 === 0) {
                triggerDrum("elec-kick", drumTime, 0.78 * grooveVel);
              }
              if (stepInBar === 2 || stepInBar === 6) {
                triggerDrum("elec-clap", drumTime, 1);
              }
              triggerDrum(
                stepInBar % 2 === 1 ? "hat-elec-open" : "hat-elec-closed",
                drumTime,
                1
              );
            } else if (style === "lofi") {
              if (stepInBar === 0 || stepInBar === 3 || stepInBar === 5) {
                triggerDrum(
                  "lofi-kick",
                  drumTime,
                  stepInBar === 3 ? 0.44 : 0.68
                );
              }
              if (
                stepInBar === 2 ||
                stepInBar === 6 ||
                (stepInBar === 7 && barIndex % 2 === 1)
              ) {
                triggerDrum(
                  stepInBar === 7 ? "lofi-ghost" : "lofi-snare",
                  drumTime,
                  1
                );
              }
              if (stepInBar % 2 === 0 || stepInBar === 7) {
                triggerDrum("hat-lofi", drumTime, 1);
              }
            } else if (style === "orchestral") {
              if (
                stepInBar === 0 ||
                stepInBar === 4 ||
                (stepInBar === 6 && barIndex % 2 === 1)
              ) {
                triggerDrum(
                  stepInBar === 0 ? "orch-timp-a" : "orch-timp-b",
                  drumTime,
                  stepInBar === 0 ? 0.72 : 0.54
                );
              }
              if (stepInBar === 0 && barIndex % 2 === 0) {
                triggerDrum("orch-cym", drumTime, 1);
              }
              if (stepInBar === 2 || stepInBar === 6) {
                triggerDrum("orch-roll", drumTime, 1);
              }
            } else {
              if (stepInBar === 0 && barIndex % 2 === 0) {
                triggerDrum("hat-rock-crash", drumTime, 1);
              }
              if (
                stepInBar === 0 ||
                stepInBar === 4 ||
                stepInBar === 3 ||
                (stepInBar === 7 && barIndex % 2 === 1)
              ) {
                triggerDrum(
                  "rock-kick",
                  drumTime,
                  (stepInBar === 3 || stepInBar === 7 ? 0.48 : 0.74) *
                    grooveVel
                );
              }
              if (
                stepInBar === 2 ||
                stepInBar === 6 ||
                (stepInBar === 7 && barIndex % 4 === 3) ||
                (stepInBar === 5 && barIndex % 2 === 1)
              ) {
                const hit: PureJsDrumHitId =
                  stepInBar === 5 && barIndex % 2 === 1
                    ? "rock-snare-ghost"
                    : stepInBar === 7 && barIndex % 4 === 3
                      ? "rock-snare-fill"
                      : "rock-snare";
                triggerDrum(hit, drumTime, 1);
              }
              triggerDrum(
                stepInBar % 2 === 0 ? "hat-rock-down" : "hat-rock-up",
                drumTime,
                1
              );
            }
          }
        }
      }

      gridStep++;
    }
  }

  // 4) Sonar pulses
  if (hasSonar) {
    const sonarStepSec = beatSec * 6;
    const stopSonarAt =
      exportMode === "cinematic"
        ? structure === "steady"
          ? alignedDuration - 1.6
          : structure === "epic-finale"
            ? alignedDuration - 3.4
            : alignedDuration - 3.0
        : alignedDuration - 0.5;
    let sonarIdx = 0;

    for (let t = beatSec * 2; t < stopSonarAt; t += sonarStepSec) {
      const note = prog.scalePool[(sonarIdx * 3) % prog.scalePool.length];
      const pan = (sonarIdx % 2 === 0 ? -1 : 1) * 0.65;
      sonarIdx++;
      addMonoToStereo(
        renderSonarPulse(note.freq),
        Math.floor(t * sampleRate),
        effSonar * 0.3,
        pan,
        dryL,
        dryR,
        delaySendL,
        delaySendR,
        reverbSendL,
        reverbSendR
      );
    }
  }

  // 5) Ping-Pong Delay
  if (delaySendL && delaySendR) {
    let dt = beatSec * 0.75;
    if (dt > 0.56) dt = beatSec * 0.5;
    dt = Math.max(0.18, Math.min(0.56, dt));
    const dFrames = Math.max(1, Math.floor(dt * sampleRate));
    const ringL = new Float32Array(dFrames);
    const ringR = new Float32Array(dFrames);
    const toneAlpha = (2 * Math.PI * 2150) / (2 * Math.PI * 2150 + sampleRate);
    let toneLp = 0;
    let ringIdx = 0;
    const [pLL, pLR] = panGains(-0.58);
    const [pRL, pRR] = panGains(0.58);

    for (let i = 0; i < totalFrames; i++) {
      const inMono = (delaySendL[i] + delaySendR[i]) * 0.5 * 0.78;
      const tapL = ringL[ringIdx];
      const tapR = ringR[ringIdx];
      toneLp += toneAlpha * (tapL - toneLp);
      ringR[ringIdx] = toneLp;
      ringL[ringIdx] = inMono + tapR * 0.34;
      ringIdx = (ringIdx + 1) % dFrames;

      const wetL = (toneLp * pLL + tapR * pRL) * 0.68;
      const wetR = (toneLp * pLR + tapR * pRR) * 0.68;
      dryL[i] += wetL;
      dryR[i] += wetR;
      if (reverbSendL && reverbSendR) {
        reverbSendL[i] += wetL * 0.52;
        reverbSendR[i] += wetR * 0.52;
      }
    }
  }

  // 6) 4-Line Stereo Comb Reverb + Dry/Wet Mix
  const dryMult = 1 - params.reverbMix * 0.42;
  const masterL = new Float32Array(totalFrames);
  const masterR = new Float32Array(totalFrames);

  if (reverbSendL && reverbSendR) {
    const finish: StudioFinish = params.studioFinish;
    const spaceMult =
      finish === "deep-space" ? 1.2 : finish === "retro-lofi" ? 0.85 : 1.0;
    const wetMult = params.reverbMix * 0.88 * spaceMult * 0.32;
    const preFrames = Math.max(
      1,
      Math.floor((finish === "deep-space" ? 0.024 : 0.016) * sampleRate)
    );
    const preRing = new Float32Array(preFrames);
    let preIdx = 0;
    const inToneHz =
      finish === "retro-lofi" ? 2400 : finish === "deep-space" ? 5400 : 4400;
    const inToneAlpha =
      (2 * Math.PI * inToneHz) / (2 * Math.PI * inToneHz + sampleRate);
    let inToneLp = 0;

    const delayTimes =
      finish === "deep-space"
        ? [0.037, 0.047, 0.059, 0.071]
        : finish === "retro-lofi"
          ? [0.027, 0.033, 0.041, 0.049]
          : [0.029, 0.037, 0.043, 0.053];
    const fb =
      finish === "deep-space" ? 0.64 : finish === "retro-lofi" ? 0.48 : 0.54;
    const dampHz =
      finish === "retro-lofi" ? 2100 : finish === "deep-space" ? 4200 : 3400;
    const dampAlpha =
      (2 * Math.PI * dampHz) / (2 * Math.PI * dampHz + sampleRate);
    const pans = [-0.76, 0.76, -0.34, 0.34];

    const cLen0 = Math.floor(delayTimes[0] * sampleRate);
    const cLen1 = Math.floor(delayTimes[1] * sampleRate);
    const cLen2 = Math.floor(delayTimes[2] * sampleRate);
    const cLen3 = Math.floor(delayTimes[3] * sampleRate);
    const cBuf0 = new Float32Array(cLen0);
    const cBuf1 = new Float32Array(cLen1);
    const cBuf2 = new Float32Array(cLen2);
    const cBuf3 = new Float32Array(cLen3);
    let ci0 = 0;
    let ci1 = 0;
    let ci2 = 0;
    let ci3 = 0;
    let d0 = 0;
    let d1 = 0;
    let d2 = 0;
    let d3 = 0;
    const [g0L, g0R] = panGains(pans[0]);
    const [g1L, g1R] = panGains(pans[1]);
    const [g2L, g2R] = panGains(pans[2]);
    const [g3L, g3R] = panGains(pans[3]);

    for (let i = 0; i < totalFrames; i++) {
      const monoIn = (reverbSendL[i] + reverbSendR[i]) * 0.5;
      const preOut = preRing[preIdx];
      preRing[preIdx] = monoIn;
      preIdx = (preIdx + 1) % preFrames;
      inToneLp += inToneAlpha * (preOut - inToneLp);

      d0 += dampAlpha * (cBuf0[ci0] - d0);
      cBuf0[ci0] = inToneLp + d0 * fb;
      ci0 = (ci0 + 1) % cLen0;

      d1 += dampAlpha * (cBuf1[ci1] - d1);
      cBuf1[ci1] = inToneLp + d1 * fb;
      ci1 = (ci1 + 1) % cLen1;

      d2 += dampAlpha * (cBuf2[ci2] - d2);
      cBuf2[ci2] = inToneLp + d2 * fb;
      ci2 = (ci2 + 1) % cLen2;

      d3 += dampAlpha * (cBuf3[ci3] - d3);
      cBuf3[ci3] = inToneLp + d3 * fb;
      ci3 = (ci3 + 1) % cLen3;

      const revL = (d0 * g0L + d1 * g1L + d2 * g2L + d3 * g3L) * wetMult;
      const revR = (d0 * g0R + d1 * g1R + d2 * g2R + d3 * g3R) * wetMult;
      masterL[i] = dryL[i] * dryMult + revL;
      masterR[i] = dryR[i] * dryMult + revR;
    }
  } else {
    for (let i = 0; i < totalFrames; i++) {
      masterL[i] = dryL[i] * dryMult;
      masterR[i] = dryR[i] * dryMult;
    }
  }

  // 7) Master Envelope + Studio Finish Tone
  const targetMaster = Math.max(0.18, params.masterVolume * 0.65);
  const finishHz =
    params.studioFinish === "retro-lofi"
      ? 3200
      : params.studioFinish === "deep-space"
        ? 15500
        : 18000;
  const finishAlpha =
    (2 * Math.PI * finishHz) / (2 * Math.PI * finishHz + sampleRate);
  let finL = 0;
  let finR = 0;

  if (exportMode === "cinematic") {
    const tFadeIn = Math.min(1.6, alignedDuration * 0.2);
    const tSteadyAttack = Math.min(0.25, tFadeIn);
    const tSteadyRelease = Math.max(tFadeIn + 0.1, alignedDuration - 1.4);
    const tEpicAttack = Math.min(1.8, alignedDuration * 0.22);
    const tEpicClimax = Math.max(tEpicAttack + 0.1, alignedDuration * 0.72);
    const tEpicRelease = Math.max(
      tEpicClimax + 0.05,
      alignedDuration - Math.min(3.5, alignedDuration * 0.2)
    );
    const tCresAttack = Math.min(1.6, alignedDuration * 0.2);
    const tCresPeak = Math.max(tCresAttack + 0.1, alignedDuration * 0.62);
    const tCresRelease = Math.max(
      tCresPeak + 0.05,
      alignedDuration - Math.min(2.6, alignedDuration * 0.2)
    );

    for (let i = 0; i < totalFrames; i++) {
      const t = i / sampleRate;
      let env = targetMaster;
      if (structure === "steady") {
        if (t < tSteadyAttack) env = (t / tSteadyAttack) * targetMaster;
        else if (t > tSteadyRelease)
          env =
            targetMaster *
            Math.max(
              0,
              1 - (t - tSteadyRelease) / Math.max(0.05, alignedDuration - tSteadyRelease)
            );
      } else if (structure === "epic-finale") {
        if (t < tEpicAttack) env = (t / tEpicAttack) * targetMaster * 0.72;
        else if (t < tEpicClimax) {
          const p = (t - tEpicAttack) / (tEpicClimax - tEpicAttack);
          env =
            targetMaster * 0.72 +
            p * (Math.min(0.92, targetMaster * 1.15) - targetMaster * 0.72);
        } else if (t < tEpicRelease) {
          const p = (t - tEpicClimax) / (tEpicRelease - tEpicClimax);
          const peak = Math.min(0.92, targetMaster * 1.15);
          env = peak + p * (targetMaster * 0.94 - peak);
        } else {
          env =
            targetMaster *
            0.94 *
            Math.max(
              0,
              1 - (t - tEpicRelease) / Math.max(0.05, alignedDuration - tEpicRelease)
            );
        }
      } else {
        if (t < tCresAttack) env = (t / tCresAttack) * targetMaster * 0.85;
        else if (t < tCresPeak) {
          const p = (t - tCresAttack) / (tCresPeak - tCresAttack);
          env =
            targetMaster * 0.85 +
            p * (Math.min(0.88, targetMaster * 1.1) - targetMaster * 0.85);
        } else if (t < tCresRelease) {
          const p = (t - tCresPeak) / (tCresRelease - tCresPeak);
          const peak = Math.min(0.88, targetMaster * 1.1);
          env = peak + p * (targetMaster * 0.9 - peak);
        } else {
          env =
            targetMaster *
            0.9 *
            Math.max(
              0,
              1 - (t - tCresRelease) / Math.max(0.05, alignedDuration - tCresRelease)
            );
        }
      }
      finL += finishAlpha * (masterL[i] * env - finL);
      finR += finishAlpha * (masterR[i] * env - finR);
      masterL[i] = finL;
      masterR[i] = finR;
    }
  } else {
    for (let i = 0; i < totalFrames; i++) {
      finL += finishAlpha * (masterL[i] * targetMaster - finL);
      finR += finishAlpha * (masterR[i] * targetMaster - finR);
      masterL[i] = finL;
      masterR[i] = finR;
    }
  }

  // 8) Seamless Loop Folding + Peak Normalization
  let outL = masterL;
  let outR = masterR;

  if (exportMode === "seamless-loop") {
    const foldedL = new Float32Array(loopFrames);
    const foldedR = new Float32Array(loopFrames);
    foldedL.set(masterL.subarray(0, loopFrames));
    foldedR.set(masterR.subarray(0, loopFrames));

    const tailFrames = Math.min(totalFrames - loopFrames, loopFrames);
    const crossfadeFrames = Math.min(Math.floor(sampleRate * 0.03), loopFrames);

    for (let i = 0; i < tailFrames; i++) {
      const tailWeight = 1 - i / tailFrames;
      const wL = foldedL[i] + masterL[loopFrames + i] * tailWeight;
      const wR = foldedR[i] + masterR[loopFrames + i] * tailWeight;
      foldedL[i] = wL > 0.98 ? 0.98 : wL < -0.98 ? -0.98 : wL;
      foldedR[i] = wR > 0.98 ? 0.98 : wR < -0.98 ? -0.98 : wR;
    }

    for (let i = 0; i < crossfadeFrames; i++) {
      const t = i / crossfadeFrames;
      const endL = foldedL[loopFrames - crossfadeFrames + i];
      const endR = foldedR[loopFrames - crossfadeFrames + i];
      foldedL[i] =
        foldedL[i] * t + endL * (1 - t) * 0.15 + foldedL[i] * (1 - t) * 0.85;
      foldedR[i] =
        foldedR[i] * t + endR * (1 - t) * 0.15 + foldedR[i] * (1 - t) * 0.85;
    }

    outL = foldedL;
    outR = foldedR;
  }

  let peak = 0;
  for (let i = 0; i < outL.length; i++) {
    const aL = outL[i] < 0 ? -outL[i] : outL[i];
    const aR = outR[i] < 0 ? -outR[i] : outR[i];
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  if (peak > 0.001) {
    const targetPeak = 0.92;
    const gain =
      peak > targetPeak ? targetPeak / peak : Math.min(4.2, targetPeak / peak);
    if (Math.abs(gain - 1) >= 0.02 || peak > 0.96) {
      for (let i = 0; i < outL.length; i++) {
        const sL = outL[i] * gain;
        const sR = outR[i] * gain;
        outL[i] = sL > 0.985 || sL < -0.985 ? Math.tanh(sL) : sL;
        outR[i] = sR > 0.985 || sR < -0.985 ? Math.tanh(sR) : sR;
      }
    }
  }

  return {
    left: outL,
    right: outR,
    sampleRate,
    exportMode,
    exportFormat,
    actualDurationSeconds: Math.round((outL.length / sampleRate) * 10) / 10,
  };
}

export function createAudioBufferFromStereoPcm(
  sampleRate: number,
  left: Float32Array,
  right: Float32Array,
  fallbackAudioCtx?: BaseAudioContext | null
): AudioBuffer {
  let buffer: AudioBuffer | null = null;
  if (typeof AudioBuffer === "function") {
    try {
      buffer = new AudioBuffer({
        length: left.length,
        numberOfChannels: 2,
        sampleRate,
      });
    } catch {
      buffer = null;
    }
  }
  if (!buffer && fallbackAudioCtx) {
    try {
      buffer = fallbackAudioCtx.createBuffer(2, left.length, sampleRate);
    } catch {
      buffer = null;
    }
  }
  if (!buffer) {
    const helperCtx = new OfflineAudioContext(2, 1, sampleRate);
    buffer = helperCtx.createBuffer(2, left.length, sampleRate);
  }
  buffer.getChannelData(0).set(left);
  buffer.getChannelData(1).set(right);
  return buffer;
}
