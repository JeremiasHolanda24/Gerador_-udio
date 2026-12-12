import {
  buildMelodySequence,
  CHORD_PROGRESSIONS,
  DEFAULT_SYNTH_PARAMS,
} from "../data/presets";
import {
  ArrangementStructure,
  ArpPatternMode,
  AudioExportFormat,
  ExportMode,
  MelodyDensity,
  PreviewInstrumentId,
  RhythmStyle,
  StudioFinish,
  SynthParams,
  SynthTimbreId,
} from "../types/solaris";
import {
  OptimizedExportResult,
  packageOptimizedAudio,
} from "./audioExporter";
import {
  PureJsDrumHitId,
  createAudioBufferFromStereoPcm,
  renderPureJsPcmMix,
} from "./pureJsTrackRenderer";
import { ZipEntryInput, buildUncompressedZipBlob } from "./zipBuilder";

export type ArrangementSection = "A" | "B" | "climax" | "bridge";

export function getArrangementSection(
  barIndex: number,
  structure: ArrangementStructure = "crescendo"
): ArrangementSection {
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

export function isInstrumentAudible(
  id: PreviewInstrumentId,
  params: SynthParams
): boolean {
  const muted = params.mutedInstruments ?? [];
  if (muted.includes(id)) return false;
  const soloed = params.soloedInstruments ?? [];
  if (soloed.length > 0 && !soloed.includes(id)) return false;
  return true;
}

const VALID_TIMBRES: SynthTimbreId[] = [
  "analog-strings",
  "fm-bells",
  "space-organ",
  "orbital-bass",
];
const VALID_RHYTHMS: RhythmStyle[] = [
  "rock",
  "electronic",
  "lofi",
  "orchestral",
];
const VALID_FINISHES: StudioFinish[] = [
  "clean-studio",
  "deep-space",
  "retro-lofi",
];
const VALID_STRUCTURES: ArrangementStructure[] = [
  "crescendo",
  "steady",
  "epic-finale",
];
const VALID_DENSITIES: MelodyDensity[] = ["minimal", "balanced", "rich"];
const VALID_ARP_MODES = new Set(["ascending", "pendulum", "cosmic-scatter"]);

function finiteNum(val: unknown, fallback: number, min: number, max: number): number {
  const num =
    typeof val === "string" && val.trim() !== "" ? Number(val) : val;
  if (typeof num !== "number" || !Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

const VALID_INSTRUMENT_IDS = new Set<PreviewInstrumentId>([
  "piano",
  "violin",
  "acousticGuitar",
  "guitar",
  "bass",
  "flute",
  "drums",
  "pad",
  "sub",
  "wind",
  "sonar",
  "arp",
]);

function filterInstrumentIds(list: unknown): PreviewInstrumentId[] {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is PreviewInstrumentId =>
      typeof item === "string" &&
      VALID_INSTRUMENT_IDS.has(item as PreviewInstrumentId)
  );
}

export function sanitizeEngineParams(
  raw?: Partial<SynthParams> | null,
  fallbackBpm?: number,
  fallbackTimbre?: SynthTimbreId
): SynthParams {
  const src = raw && typeof raw === "object" ? raw : {};
  const safeBpmFallback = finiteNum(
    fallbackBpm,
    DEFAULT_SYNTH_PARAMS.tempoBpm,
    40,
    200
  );
  const safeTimbreFallback =
    fallbackTimbre && VALID_TIMBRES.includes(fallbackTimbre)
      ? fallbackTimbre
      : DEFAULT_SYNTH_PARAMS.synthTimbre;

  return {
    filterCutoff: finiteNum(src.filterCutoff, DEFAULT_SYNTH_PARAMS.filterCutoff, 120, 8000),
    reverbMix: finiteNum(src.reverbMix, DEFAULT_SYNTH_PARAMS.reverbMix, 0, 1),
    synthPadMix: finiteNum(src.synthPadMix, DEFAULT_SYNTH_PARAMS.synthPadMix, 0, 1),
    subDroneGain: finiteNum(src.subDroneGain, DEFAULT_SYNTH_PARAMS.subDroneGain, 0, 1),
    cosmicWindGain: finiteNum(src.cosmicWindGain, DEFAULT_SYNTH_PARAMS.cosmicWindGain, 0, 1),
    sonarPulseGain: finiteNum(src.sonarPulseGain, DEFAULT_SYNTH_PARAMS.sonarPulseGain, 0, 1),
    arpeggioGain: finiteNum(src.arpeggioGain, DEFAULT_SYNTH_PARAMS.arpeggioGain, 0, 1),
    guitarGain: finiteNum(src.guitarGain, DEFAULT_SYNTH_PARAMS.guitarGain, 0, 1),
    acousticGuitarGain: finiteNum(
      src.acousticGuitarGain,
      DEFAULT_SYNTH_PARAMS.acousticGuitarGain,
      0,
      1
    ),
    pianoGain: finiteNum(src.pianoGain, DEFAULT_SYNTH_PARAMS.pianoGain, 0, 1),
    violinGain: finiteNum(src.violinGain, DEFAULT_SYNTH_PARAMS.violinGain, 0, 1),
    bassGain: finiteNum(src.bassGain, DEFAULT_SYNTH_PARAMS.bassGain, 0, 1),
    fluteGain: finiteNum(src.fluteGain, DEFAULT_SYNTH_PARAMS.fluteGain, 0, 1),
    drumsGain: finiteNum(src.drumsGain, DEFAULT_SYNTH_PARAMS.drumsGain, 0, 1),
    rhythmStyle: VALID_RHYTHMS.includes(src.rhythmStyle as RhythmStyle)
      ? (src.rhythmStyle as RhythmStyle)
      : DEFAULT_SYNTH_PARAMS.rhythmStyle,
    studioFinish: VALID_FINISHES.includes(src.studioFinish as StudioFinish)
      ? (src.studioFinish as StudioFinish)
      : DEFAULT_SYNTH_PARAMS.studioFinish,
    arrangementStructure: VALID_STRUCTURES.includes(
      src.arrangementStructure as ArrangementStructure
    )
      ? (src.arrangementStructure as ArrangementStructure)
      : DEFAULT_SYNTH_PARAMS.arrangementStructure,
    melodyDensity: VALID_DENSITIES.includes(src.melodyDensity as MelodyDensity)
      ? (src.melodyDensity as MelodyDensity)
      : (DEFAULT_SYNTH_PARAMS.melodyDensity ?? "balanced"),
    tempoBpm: finiteNum(src.tempoBpm, safeBpmFallback, 40, 200),
    progressionIndex:
      Math.max(
        0,
        Math.floor(finiteNum(src.progressionIndex, DEFAULT_SYNTH_PARAMS.progressionIndex, 0, 999))
      ) % CHORD_PROGRESSIONS.length,
    masterVolume: finiteNum(src.masterVolume, DEFAULT_SYNTH_PARAMS.masterVolume, 0.05, 1),
    synthTimbre: VALID_TIMBRES.includes(src.synthTimbre as SynthTimbreId)
      ? (src.synthTimbre as SynthTimbreId)
      : safeTimbreFallback,
    arpPatternMode:
      typeof src.arpPatternMode === "string" && VALID_ARP_MODES.has(src.arpPatternMode)
        ? (src.arpPatternMode as ArpPatternMode)
        : DEFAULT_SYNTH_PARAMS.arpPatternMode,
    melodySeed: Math.max(
      0,
      Math.floor(finiteNum(src.melodySeed, DEFAULT_SYNTH_PARAMS.melodySeed, 0, 99999))
    ),
    mutedInstruments: filterInstrumentIds(src.mutedInstruments),
    soloedInstruments: filterInstrumentIds(src.soloedInstruments),
  };
}

function getEffectiveGain(
  id: PreviewInstrumentId,
  rawGain: number,
  params: SynthParams
): number {
  const safeGain = Number.isFinite(rawGain) ? rawGain : 0;
  return isInstrumentAudible(id, params) ? safeGain : 0;
}

const SPACE_IMPULSE_CACHE = new Map<
  string,
  [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]
>();
const COSMIC_NOISE_CACHE = new Map<string, Float32Array<ArrayBuffer>>();
const DRUM_NOISE_CACHE = new Map<number, Float32Array<ArrayBuffer>>();
const DRUM_HIT_PCM_CACHE = new Map<string, Float32Array<ArrayBuffer>>();

function createSpaceImpulseBuffer(
  ctx: BaseAudioContext,
  durationSeconds = 4.2,
  decay = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSeconds);
  const cacheKey = `${sampleRate}:${length}:${decay}`;
  let channels = SPACE_IMPULSE_CACHE.get(cacheKey);

  if (!channels) {
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    const fadeInSamples = Math.max(1, Math.floor(sampleRate * 0.004));
    const decayMult = Math.exp(-(decay * 2.15) / Math.max(1, length));
    let env = 0.52;
    let rng = 0x51f23a7b | 0;

    for (let i = 0; i < length; i++) {
      const ramp = i < fadeInSamples ? i / fadeInSamples : 1;
      const amp = env * ramp;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const nL = rng * 4.656612873077393e-10;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const nR = rng * 4.656612873077393e-10;
      left[i] = nL * amp;
      right[i] = nR * amp * 1.03;
      env *= decayMult;
    }
    channels = [left, right];
    SPACE_IMPULSE_CACHE.set(cacheKey, channels);
  }

  const impulse = ctx.createBuffer(2, length, sampleRate);
  impulse.copyToChannel(channels[0], 0);
  impulse.copyToChannel(channels[1], 1);
  return impulse;
}

function createCosmicNoiseBuffer(
  ctx: BaseAudioContext,
  durationSeconds = 6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSeconds);
  const cacheKey = `${sampleRate}:${length}`;
  let data = COSMIC_NOISE_CACHE.get(cacheKey);

  if (!data) {
    data = new Float32Array(length);
    let lastOut = 0;
    let rng = 0x243f6a88 | 0;
    for (let i = 0; i < length; i++) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const white = rng * 4.656612873077393e-10;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 2.8;
    }
    COSMIC_NOISE_CACHE.set(cacheKey, data);
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

interface CachedWaveBank {
  warmSaw: PeriodicWave;
  warmViolin: PeriodicWave;
  acousticWood: PeriodicWave;
  warmOrgan: PeriodicWave;
  cleanGuitarOpen: PeriodicWave;
  cleanGuitarMute: PeriodicWave;
  cleanGuitarLead: PeriodicWave;
  pianoTone: PeriodicWave;
  fluteTone: PeriodicWave;
  bassTone: PeriodicWave;
}

const WAVE_BANK_CACHE = new WeakMap<BaseAudioContext, CachedWaveBank>();

function getWaveBank(ctx: BaseAudioContext): CachedWaveBank {
  const cached = WAVE_BANK_CACHE.get(ctx);
  if (cached) return cached;

  const buildWave = (harmonics: number[]): PeriodicWave => {
    const real = new Float32Array(harmonics.length);
    const imag = new Float32Array(harmonics.length);
    for (let i = 1; i < harmonics.length; i++) {
      imag[i] = harmonics[i];
    }
    return ctx.createPeriodicWave(real, imag);
  };

  // Band-limited analog sawtooth with smooth high-order rolloff (zero digital fizz)
  const sawHarmonics = new Array<number>(17).fill(0);
  for (let k = 1; k <= 16; k++) {
    const window = Math.cos(((k - 1) * Math.PI) / 32);
    sawHarmonics[k] = (window * window) / k;
  }

  const bank: CachedWaveBank = {
    warmSaw: buildWave(sawHarmonics),
    warmViolin: buildWave([0, 1.0, 0.72, 0.48, 0.28, 0.16, 0.11, 0.065, 0.035, 0.018]),
    acousticWood: buildWave([0, 1.0, 0.56, 0.27, 0.14, 0.075, 0.035, 0.015]),
    warmOrgan: buildWave([0, 1.0, 0.52, 0.34, 0.16, 0.07]),
    cleanGuitarOpen: buildWave([0, 1.0, 0.24, 0.08]),
    cleanGuitarMute: buildWave([0, 1.0, 0.14, 0.05]),
    cleanGuitarLead: buildWave([0, 1.0, 0.24, 0.14]),
    pianoTone: buildWave([0, 1.0, 0.48, 0.22, 0.11, 0.055, 0.025]),
    fluteTone: buildWave([0, 1.0, 0.13]),
    bassTone: buildWave([0, 1.0, 0.32, 0.08]),
  };

  WAVE_BANK_CACHE.set(ctx, bank);
  return bank;
}

function computeSyncedDelayTime(tempoBpm: number): number {
  const beatSec = 60 / Math.max(40, tempoBpm);
  let dt = beatSec * 0.75; // musical dotted-eighth ping-pong
  if (dt > 0.56) {
    dt = beatSec * 0.5;
  }
  return Math.max(0.18, Math.min(0.56, dt));
}

function createPingPongDelayChain(
  ctx: BaseAudioContext,
  tempoBpm: number,
  dryDest: AudioNode,
  reverbDest: AudioNode | null
): { input: GainNode; delayL: DelayNode; delayR: DelayNode } {
  const dt = computeSyncedDelayTime(tempoBpm);
  const input = ctx.createGain();
  input.gain.value = 0.78;

  const delayL = ctx.createDelay(1.5);
  delayL.delayTime.value = dt;
  const delayR = ctx.createDelay(1.5);
  delayR.delayTime.value = dt;

  const panL = ctx.createStereoPanner();
  panL.pan.value = -0.58;
  const panR = ctx.createStereoPanner();
  panR.pan.value = 0.58;

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = "lowpass";
  toneFilter.frequency.value = 2150;
  toneFilter.Q.value = 0.65;

  const feedback = ctx.createGain();
  feedback.gain.value = 0.34;

  const wetOut = ctx.createGain();
  wetOut.gain.value = 0.68;

  input.connect(delayL);
  delayL.connect(toneFilter);
  toneFilter.connect(panL).connect(wetOut);
  toneFilter.connect(delayR);
  delayR.connect(panR).connect(wetOut);
  delayR.connect(feedback).connect(delayL);

  wetOut.connect(dryDest);
  if (reverbDest) {
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.52;
    wetOut.connect(reverbSend).connect(reverbDest);
  }

  return { input, delayL, delayR };
}

function createStereoChorusChain(
  ctx: BaseAudioContext,
  destination: AudioNode,
  stopTime?: number
): { input: GainNode; lfo: OscillatorNode } {
  const input = ctx.createGain();
  input.gain.value = 1.0;

  // Clean centered dry pass
  const dry = ctx.createGain();
  dry.gain.value = 0.78;
  input.connect(dry).connect(destination);

  // Subtle 2-tap analog stereo chorus
  const delayL = ctx.createDelay(0.1);
  delayL.delayTime.value = 0.013;
  const delayR = ctx.createDelay(0.1);
  delayR.delayTime.value = 0.019;

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.42;

  const depthL = ctx.createGain();
  depthL.gain.value = 0.0024;
  const depthR = ctx.createGain();
  depthR.gain.value = -0.0024;

  lfo.connect(depthL).connect(delayL.delayTime);
  lfo.connect(depthR).connect(delayR.delayTime);
  lfo.start(0);
  if (stopTime !== undefined) {
    lfo.stop(stopTime);
  }

  const panL = ctx.createStereoPanner();
  panL.pan.value = -0.62;
  const panR = ctx.createStereoPanner();
  panR.pan.value = 0.62;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.34;

  input.connect(delayL).connect(panL).connect(wetGain);
  input.connect(delayR).connect(panR).connect(wetGain);
  wetGain.connect(destination);

  return { input, lfo };
}

function createStaticStereoSpreadChain(
  ctx: BaseAudioContext,
  destination: AudioNode
): GainNode {
  const input = ctx.createGain();
  input.gain.value = 1.0;

  const dry = ctx.createGain();
  dry.gain.value = 0.78;
  input.connect(dry).connect(destination);

  const delayL = ctx.createDelay(0.05);
  delayL.delayTime.value = 0.011;
  const delayR = ctx.createDelay(0.05);
  delayR.delayTime.value = 0.017;

  const panL = ctx.createStereoPanner();
  panL.pan.value = -0.62;
  const panR = ctx.createStereoPanner();
  panR.pan.value = 0.62;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.32;

  input.connect(delayL).connect(panL).connect(wetGain);
  input.connect(delayR).connect(panR).connect(wetGain);
  wetGain.connect(destination);

  return input;
}

function createFastOfflineReverb(
  ctx: BaseAudioContext,
  finish: StudioFinish,
  destination: AudioNode
): GainNode {
  const input = ctx.createGain();
  input.gain.value = 1.0;

  const preDelay = ctx.createDelay(0.06);
  preDelay.delayTime.value = finish === "deep-space" ? 0.024 : 0.016;

  const inputTone = ctx.createBiquadFilter();
  inputTone.type = "lowpass";
  inputTone.frequency.value =
    finish === "retro-lofi" ? 2400 : finish === "deep-space" ? 5400 : 4400;
  inputTone.Q.value = 0.7;

  input.connect(preDelay).connect(inputTone);

  const delayTimes =
    finish === "deep-space"
      ? [0.037, 0.047, 0.059, 0.071]
      : finish === "retro-lofi"
        ? [0.027, 0.033, 0.041, 0.049]
        : [0.029, 0.037, 0.043, 0.053];
  const feedbackLevel =
    finish === "deep-space" ? 0.64 : finish === "retro-lofi" ? 0.48 : 0.54;
  const dampHz =
    finish === "retro-lofi" ? 2100 : finish === "deep-space" ? 4200 : 3400;
  const pans = [-0.76, 0.76, -0.34, 0.34];

  const sumGain = ctx.createGain();
  sumGain.gain.value = 0.32;
  sumGain.connect(destination);

  delayTimes.forEach((dt, idx) => {
    const combDelay = ctx.createDelay(0.15);
    combDelay.delayTime.value = dt;

    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = dampHz;
    damp.Q.value = 0.5;

    const fb = ctx.createGain();
    fb.gain.value = feedbackLevel;

    const pan = ctx.createStereoPanner();
    pan.pan.value = pans[idx];

    inputTone.connect(combDelay);
    combDelay.connect(damp);
    damp.connect(fb).connect(combDelay);
    damp.connect(pan).connect(sumGain);
  });

  return input;
}

function createBusHighpass(
  ctx: BaseAudioContext,
  cutoffHz: number,
  destination: AudioNode
): BiquadFilterNode {
  const hpf = ctx.createBiquadFilter();
  hpf.type = "highpass";
  hpf.frequency.value = cutoffHz;
  hpf.Q.value = 0.65;
  hpf.connect(destination);
  return hpf;
}

function createPanRouter(
  ctx: BaseAudioContext,
  destination: AudioNode
): (pan: number) => AudioNode {
  const levels = [-0.6, -0.36, -0.18, 0, 0.18, 0.36, 0.6];
  const nodes = levels.map((val) => {
    if (val === 0) return destination;
    const p = ctx.createStereoPanner();
    p.pan.value = val;
    p.connect(destination);
    return p;
  });
  return (pan: number): AudioNode => {
    let bestIdx = 3;
    let bestDist = Infinity;
    for (let i = 0; i < levels.length; i++) {
      const d = Math.abs(pan - levels[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return nodes[bestIdx];
  };
}

function getTimbreWaveforms(
  timbre: SynthTimbreId,
  voiceIndex: number
): { primary: OscillatorType; secondary: OscillatorType; detuneSpread: number; subMult: number } {
  switch (timbre) {
    case "fm-bells":
      return {
        primary: "sine",
        secondary: "triangle",
        detuneSpread: 4,
        subMult: 2,
      };
    case "space-organ":
      return {
        primary: voiceIndex % 2 === 0 ? "triangle" : "square",
        secondary: "sine",
        detuneSpread: 5,
        subMult: 1.5,
      };
    case "orbital-bass":
      return {
        primary: "sawtooth",
        secondary: "sawtooth",
        detuneSpread: 11,
        subMult: 0.5,
      };
    case "analog-strings":
    default:
      return {
        primary: voiceIndex % 2 === 0 ? "sawtooth" : "triangle",
        secondary: "triangle",
        detuneSpread: 8,
        subMult: 1,
      };
  }
}

function createDrumNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 1.25);
  let data = DRUM_NOISE_CACHE.get(sampleRate);

  if (!data) {
    data = new Float32Array(length);
    let rng = 0x85a308d3 | 0;
    for (let i = 0; i < length; i++) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      data[i] = rng * 4.656612873077393e-10;
    }
    DRUM_NOISE_CACHE.set(sampleRate, data);
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

type DrumHitId =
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

interface PreRenderedDrumKit {
  hits: Record<DrumHitId, AudioBuffer>;
}

const DRUM_KIT_CACHE = new WeakMap<BaseAudioContext, PreRenderedDrumKit>();

function getOrSynthesizeDrumHitPcm(
  id: DrumHitId,
  sampleRate: number
): Float32Array<ArrayBuffer> {
  const key = `${sampleRate}:${id}`;
  const cached = DRUM_HIT_PCM_CACHE.get(key);
  if (cached) return cached;

  const makeBuf = (sec: number) =>
    new Float32Array(new ArrayBuffer(Math.max(64, Math.ceil(sampleRate * sec)) * 4));
  let rng = (0x6d2b79f5 ^ id.length * 0x1b873593) | 0;
  const nextWhite = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return rng * 4.656612873077393e-10;
  };

  let out: Float32Array<ArrayBuffer>;

  const renderKick = (
    durSec: number,
    fStart: number,
    fEnd: number,
    sweepSec: number,
    attackSec: number,
    withClick: boolean,
    lpCutoffHz?: number
  ) => {
    const buf = makeBuf(durSec);
    let phase = 0;
    let clickPhase = 0;
    let lpState = 0;
    const lpAlpha = lpCutoffHz
      ? (2 * Math.PI * lpCutoffHz) / (2 * Math.PI * lpCutoffHz + sampleRate)
      : 1;
    const logRatio = Math.log(fEnd / fStart);
    for (let i = 0; i < buf.length; i++) {
      const t = i / sampleRate;
      const frac = Math.min(1, t / sweepSec);
      const f = fStart * Math.exp(logRatio * frac);
      phase += (2 * Math.PI * f) / sampleRate;
      const env =
        t < attackSec
          ? t / attackSec
          : Math.exp(-((t - attackSec) * 6.4) / Math.max(0.05, durSec - attackSec));
      let sample = Math.sin(phase) * env;
      if (withClick && t < 0.036) {
        const cFrac = Math.min(1, t / 0.024);
        const cf = 840 * Math.exp(Math.log(160 / 840) * cFrac);
        clickPhase += cf / sampleRate;
        const tri = 4 * Math.abs((clickPhase % 1) - 0.5) - 1;
        const cEnv = t < 0.004 ? t / 0.004 : Math.exp(-((t - 0.004) * 8) / 0.032);
        sample += tri * cEnv * 0.34;
      }
      if (lpCutoffHz) {
        lpState += lpAlpha * (sample - lpState);
        buf[i] = lpState;
      } else {
        buf[i] = sample;
      }
    }
    return buf;
  };

  const renderMetallicHat = (
    durSec: number,
    peak: number,
    hpHz: number
  ) => {
    const buf = makeBuf(durSec);
    const rc = 1 / (2 * Math.PI * hpHz);
    const dt = 1 / sampleRate;
    const alpha = rc / (rc + dt);
    let prevIn = 0;
    let prevOut = 0;
    let pA = 0;
    let pB = 0;
    for (let i = 0; i < buf.length; i++) {
      const t = i / sampleRate;
      pA = (pA + 3040 / sampleRate) % 1;
      pB = (pB + 4510 / sampleRate) % 1;
      const sqA = pA < 0.5 ? 1 : -1;
      const sqB = pB < 0.5 ? 1 : -1;
      const raw = nextWhite() + 0.24 * (sqA + sqB);
      const hp = alpha * (prevOut + raw - prevIn);
      prevIn = raw;
      prevOut = hp;
      const env =
        t < 0.003
          ? t / 0.003
          : Math.exp(-((t - 0.003) * 7.5) / Math.max(0.02, durSec - 0.003));
      buf[i] = hp * peak * env;
    }
    return buf;
  };

  const renderBandpassNoise = (
    durSec: number,
    centerHz: number,
    q: number,
    attackSec: number,
    peak: number,
    bodySweep?: { fStart: number; fEnd: number; sweepSec: number; level: number; dur: number }
  ) => {
    const buf = makeBuf(durSec);
    const w0 = (2 * Math.PI * centerHz) / sampleRate;
    const alpha = Math.sin(w0) / (2 * q);
    const b0 = alpha;
    const b2 = -alpha;
    const a0 = 1 + alpha;
    const a1 = -2 * Math.cos(w0);
    const a2 = 1 - alpha;
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    let bodyPhase = 0;

    for (let i = 0; i < buf.length; i++) {
      const t = i / sampleRate;
      const x0 = nextWhite();
      const y0 = (b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;

      const nEnv =
        t < attackSec
          ? t / attackSec
          : Math.exp(-((t - attackSec) * 6.8) / Math.max(0.04, durSec - attackSec));
      let sample = y0 * nEnv * peak;

      if (bodySweep && t < bodySweep.dur) {
        const frac = Math.min(1, t / bodySweep.sweepSec);
        const bf =
          bodySweep.fStart *
          Math.exp(Math.log(bodySweep.fEnd / bodySweep.fStart) * frac);
        bodyPhase += bf / sampleRate;
        const tri = 4 * Math.abs((bodyPhase % 1) - 0.5) - 1;
        const bEnv =
          t < 0.005
            ? t / 0.005
            : Math.exp(-((t - 0.005) * 6.8) / Math.max(0.04, bodySweep.dur - 0.005));
        sample += tri * bEnv * bodySweep.level;
      }

      buf[i] = sample;
    }
    return buf;
  };

  switch (id) {
    case "rock-kick":
      out = renderKick(0.28, 155, 46, 0.11, 0.006, true);
      break;
    case "rock-snare":
      out = renderBandpassNoise(0.24, 2250, 0.72, 0.005, 0.44, {
        fStart: 225,
        fEnd: 134,
        sweepSec: 0.09,
        level: 0.34,
        dur: 0.16,
      });
      break;
    case "rock-snare-fill":
      out = renderBandpassNoise(0.22, 2250, 0.72, 0.005, 0.27, {
        fStart: 225,
        fEnd: 134,
        sweepSec: 0.09,
        level: 0.21,
        dur: 0.15,
      });
      break;
    case "rock-snare-ghost":
      out = renderBandpassNoise(0.12, 2100, 0.7, 0.005, 0.11);
      break;
    case "elec-kick":
      out = renderKick(0.25, 142, 43, 0.085, 0.004, false);
      break;
    case "elec-clap":
      out = renderBandpassNoise(0.19, 1850, 0.85, 0.004, 0.44);
      break;
    case "lofi-kick":
      out = renderKick(0.27, 112, 46, 0.12, 0.01, false, 260);
      break;
    case "lofi-snare":
      out = renderBandpassNoise(0.16, 1400, 0.8, 0.008, 0.3);
      break;
    case "lofi-ghost":
      out = renderBandpassNoise(0.1, 1150, 0.8, 0.008, 0.13);
      break;
    case "orch-timp-a":
      out = renderKick(0.62, 92, 52, 0.24, 0.018, false);
      break;
    case "orch-timp-b":
      out = renderKick(0.62, 78, 52, 0.24, 0.018, false);
      break;
    case "orch-cym":
      out = renderBandpassNoise(1.2, 5800, 0.65, 0.28, 0.17);
      break;
    case "orch-roll":
      out = renderBandpassNoise(0.18, 1750, 1.1, 0.01, 0.2);
      break;
    case "hat-elec-open":
      out = renderMetallicHat(0.13, 0.17, 7200);
      break;
    case "hat-elec-closed":
      out = renderMetallicHat(0.055, 0.085, 7200);
      break;
    case "hat-lofi":
      out = renderMetallicHat(0.085, 0.08, 5400);
      break;
    case "hat-rock-down":
      out = renderMetallicHat(0.1, 0.16, 6600);
      break;
    case "hat-rock-up":
      out = renderMetallicHat(0.06, 0.09, 6600);
      break;
    case "hat-rock-crash":
      out = renderMetallicHat(0.86, 0.17, 4800);
      break;
  }

  DRUM_HIT_PCM_CACHE.set(key, out);
  return out;
}

function getPreRenderedDrumKit(ctx: BaseAudioContext): PreRenderedDrumKit {
  const existing = DRUM_KIT_CACHE.get(ctx);
  if (existing) return existing;

  const sr = ctx.sampleRate;
  const ids: DrumHitId[] = [
    "rock-kick",
    "rock-snare",
    "rock-snare-fill",
    "rock-snare-ghost",
    "elec-kick",
    "elec-clap",
    "lofi-kick",
    "lofi-snare",
    "lofi-ghost",
    "orch-timp-a",
    "orch-timp-b",
    "orch-cym",
    "orch-roll",
    "hat-elec-open",
    "hat-elec-closed",
    "hat-lofi",
    "hat-rock-down",
    "hat-rock-up",
    "hat-rock-crash",
  ];
  const hits = {} as Record<DrumHitId, AudioBuffer>;
  for (const id of ids) {
    const pcm = getOrSynthesizeDrumHitPcm(id, sr);
    const buf = ctx.createBuffer(1, pcm.length, sr);
    buf.copyToChannel(pcm, 0);
    hits[id] = buf;
  }

  const kit: PreRenderedDrumKit = { hits };
  DRUM_KIT_CACHE.set(ctx, kit);
  return kit;
}

function playDrumHitBuffer(
  ctx: BaseAudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  time: number,
  gain = 1
): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  if (Math.abs(gain - 1) > 0.02) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    src.connect(g).connect(destination);
  } else {
    src.connect(destination);
  }
  src.start(time);
}

function createRockGuitarAmpChain(
  ctx: BaseAudioContext,
  destination: AudioNode
): AudioNode {
  const input = ctx.createGain();
  input.gain.value = 0.85;

  const preHighpass = ctx.createBiquadFilter();
  preHighpass.type = "highpass";
  preHighpass.frequency.value = 95;

  const bodyWarmth = ctx.createBiquadFilter();
  bodyWarmth.type = "lowshelf";
  bodyWarmth.frequency.value = 190;
  bodyWarmth.gain.value = 1.8;

  const cleanClarity = ctx.createBiquadFilter();
  cleanClarity.type = "peaking";
  cleanClarity.frequency.value = 1400;
  cleanClarity.Q.value = 0.8;
  cleanClarity.gain.value = 1.5;

  // Smooth studio clean cabinet roll-off without any distortion or harsh upper buzz
  const cabLowpass = ctx.createBiquadFilter();
  cabLowpass.type = "lowpass";
  cabLowpass.frequency.value = 3100;
  cabLowpass.Q.value = 0.65;

  input
    .connect(preHighpass)
    .connect(bodyWarmth)
    .connect(cleanClarity)
    .connect(cabLowpass)
    .connect(destination);

  return input;
}

function normalizeGuitarRegister(
  freq: number,
  minHz: number,
  maxHz: number
): number {
  if (!Number.isFinite(freq) || freq <= 0) return minHz;
  let f = freq;
  for (let i = 0; i < 16 && f < minHz; i++) f *= 2;
  for (let i = 0; i < 16 && f > maxHz; i++) f /= 2;
  return Number.isFinite(f) ? f : minHz;
}

function scheduleCleanElectricString(
  ctx: BaseAudioContext,
  destination: AudioNode,
  freq: number,
  time: number,
  level: number,
  durationSec: number,
  style: "open" | "palm-mute" | "lead"
): void {
  const bank = getWaveBank(ctx);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.setPeriodicWave(
    style === "palm-mute"
      ? bank.cleanGuitarMute
      : style === "lead"
        ? bank.cleanGuitarLead
        : bank.cleanGuitarOpen
  );
  osc.frequency.setValueAtTime(freq, time);

  const attackSec = style === "palm-mute" ? 0.006 : 0.01;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(level, time + attackSec);
  env.gain.exponentialRampToValueAtTime(
    Math.max(0.001, level * 0.38),
    time + durationSec * 0.45
  );
  env.gain.exponentialRampToValueAtTime(0.0001, time + durationSec);

  osc.connect(env).connect(destination);
  osc.start(time);
  osc.stop(time + durationSec + 0.04);
}

function scheduleRockGuitarHit(
  ctx: BaseAudioContext,
  ampInput: AudioNode,
  rawFreq: number,
  time: number,
  kind: "power-chord" | "palm-mute" | "lead",
  panVal: number,
  options?: { sharedPanRouter?: (pan: number) => AudioNode }
): void {
  const rootFreq =
    kind === "lead"
      ? normalizeGuitarRegister(rawFreq, 240, 520)
      : normalizeGuitarRegister(rawFreq, 92, 185);

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = "lowpass";
  toneFilter.Q.value = 0.7;
  const peakCutoff =
    kind === "palm-mute"
      ? Math.min(1150, rootFreq * 3.8)
      : kind === "lead"
        ? Math.min(2900, rootFreq * 5.2)
        : Math.min(2300, rootFreq * 4.5);
  const tailCutoff = Math.max(260, rootFreq * 1.45);
  const filterDecay = kind === "palm-mute" ? 0.2 : 0.55;
  toneFilter.frequency.setValueAtTime(peakCutoff, time);
  toneFilter.frequency.exponentialRampToValueAtTime(tailCutoff, time + filterDecay);
  if (options?.sharedPanRouter) {
    toneFilter.connect(options.sharedPanRouter(panVal));
  } else {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    toneFilter.connect(panner).connect(ampInput);
  }

  if (kind === "power-chord") {
    scheduleCleanElectricString(ctx, toneFilter, rootFreq, time, 0.28, 1.05, "open");
    scheduleCleanElectricString(
      ctx,
      toneFilter,
      rootFreq * 1.498,
      time + 0.012,
      0.22,
      0.95,
      "open"
    );
    scheduleCleanElectricString(
      ctx,
      toneFilter,
      rootFreq * 2,
      time + 0.024,
      0.16,
      0.85,
      "open"
    );
    return;
  }

  if (kind === "palm-mute") {
    scheduleCleanElectricString(
      ctx,
      toneFilter,
      rootFreq,
      time,
      0.25,
      0.24,
      "palm-mute"
    );
    scheduleCleanElectricString(
      ctx,
      toneFilter,
      rootFreq * 1.498,
      time + 0.006,
      0.17,
      0.22,
      "palm-mute"
    );
    return;
  }

  scheduleCleanElectricString(ctx, toneFilter, rootFreq, time, 0.34, 1.08, "lead");
}

function scheduleBassNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  rawFreq: number,
  time: number,
  durationSec: number
): void {
  const bank = getWaveBank(ctx);
  const freq = normalizeGuitarRegister(rawFreq, 46, 104);
  const bassOsc = ctx.createOscillator();
  const bassFilter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  bassOsc.setPeriodicWave(bank.bassTone);
  bassOsc.frequency.setValueAtTime(freq, time);

  bassFilter.type = "lowpass";
  bassFilter.Q.value = 0.85;
  bassFilter.frequency.setValueAtTime(680, time);
  bassFilter.frequency.exponentialRampToValueAtTime(
    185,
    time + Math.min(0.36, durationSec)
  );

  const safeDur = Math.max(0.22, durationSec);
  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(0.48, time + 0.012);
  env.gain.exponentialRampToValueAtTime(0.3, time + safeDur * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, time + safeDur);

  bassOsc.connect(bassFilter).connect(env).connect(destination);
  bassOsc.start(time);
  bassOsc.stop(time + safeDur + 0.04);
}

function scheduleFluteNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  freq: number,
  time: number,
  durationSec: number,
  panVal: number,
  options?: {
    skipStaticFilter?: boolean;
    sharedVibratoLfo?: OscillatorNode;
    sharedPanRouter?: (pan: number) => AudioNode;
  }
): void {
  const bank = getWaveBank(ctx);
  const fluteFreq = normalizeGuitarRegister(freq, 392, 988);
  const safeDur = Math.max(0.35, durationSec);

  const toneOsc = ctx.createOscillator();
  const vibratoDepth = ctx.createGain();
  const localVibratoLfo = options?.sharedVibratoLfo
    ? null
    : ctx.createOscillator();

  const breathNoise = ctx.createBufferSource();
  breathNoise.buffer = noiseBuffer;
  const breathFilter = ctx.createBiquadFilter();
  const breathGain = ctx.createGain();

  const env = ctx.createGain();

  toneOsc.setPeriodicWave(bank.fluteTone);
  toneOsc.frequency.setValueAtTime(fluteFreq * 0.986, time);
  toneOsc.frequency.exponentialRampToValueAtTime(fluteFreq, time + 0.038);

  vibratoDepth.gain.setValueAtTime(0.4, time);
  vibratoDepth.gain.linearRampToValueAtTime(3.4, time + safeDur * 0.4);
  if (localVibratoLfo) {
    localVibratoLfo.type = "sine";
    localVibratoLfo.frequency.value = 5.1;
    localVibratoLfo.connect(vibratoDepth).connect(toneOsc.frequency);
  } else {
    options!.sharedVibratoLfo!.connect(vibratoDepth).connect(toneOsc.frequency);
  }

  breathFilter.type = "bandpass";
  breathFilter.frequency.value = Math.min(3400, fluteFreq * 2.4);
  breathFilter.Q.value = 1.4;
  breathGain.gain.setValueAtTime(0.0001, time);
  breathGain.gain.exponentialRampToValueAtTime(0.068, time + 0.028);
  breathGain.gain.exponentialRampToValueAtTime(0.004, time + 0.19);

  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(0.28, time + 0.075);
  env.gain.setValueAtTime(0.24, time + safeDur * 0.68);
  env.gain.exponentialRampToValueAtTime(0.0001, time + safeDur);

  const targetOut = options?.sharedPanRouter
    ? options.sharedPanRouter(panVal)
    : destination;

  if (options?.skipStaticFilter) {
    if (options.sharedPanRouter) {
      toneOsc.connect(env);
      breathNoise.connect(breathFilter).connect(breathGain).connect(env);
      env.connect(targetOut);
    } else {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panVal, time);
      toneOsc.connect(panner);
      breathNoise.connect(breathFilter).connect(breathGain).connect(panner);
      panner.connect(env).connect(targetOut);
    }
  } else {
    const fluteFilter = ctx.createBiquadFilter();
    fluteFilter.type = "lowpass";
    fluteFilter.frequency.value = 3200;
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    toneOsc.connect(fluteFilter);
    breathNoise.connect(breathFilter).connect(breathGain).connect(fluteFilter);
    fluteFilter.connect(panner).connect(env).connect(targetOut);
  }

  toneOsc.start(time);
  localVibratoLfo?.start(time);
  breathNoise.start(time);

  toneOsc.stop(time + safeDur + 0.05);
  localVibratoLfo?.stop(time + safeDur + 0.05);
  breathNoise.stop(time + Math.min(0.24, safeDur));
}

function scheduleDrumStepForStyle(
  ctx: BaseAudioContext,
  destination: AudioNode,
  _noiseBuffer: AudioBuffer | null,
  style: RhythmStyle,
  stepInBar: number,
  barIndex: number,
  rawTime: number,
  section: ArrangementSection = "A"
): void {
  const step = stepInBar % 8;
  const barInSection = barIndex % 4;
  // In the breathing bridge (bars 12-13), thin out busy hits while keeping pulse & bar 15 build fill
  if (
    section === "bridge" &&
    barInSection < 2 &&
    step !== 0 &&
    step !== 4 &&
    step % 2 !== 0
  ) {
    return;
  }

  const kit = getPreRenderedDrumKit(ctx);
  const swingDelay =
    step % 2 === 1
      ? style === "lofi"
        ? 0.011
        : style === "orchestral"
          ? 0.003
          : 0.005
      : 0;
  const time = rawTime + swingDelay;
  const sectionVelBoost =
    section === "climax" ? 1.08 : section === "bridge" && barInSection < 2 ? 0.78 : 1.0;
  const grooveVel =
    (step === 0
      ? 1.0
      : step === 4
        ? 0.94
        : step % 2 === 0
          ? 0.88
          : 0.76) * sectionVelBoost;

  if (style === "electronic") {
    if (step % 2 === 0) {
      playDrumHitBuffer(ctx, destination, kit.hits["elec-kick"], time, 0.78 * grooveVel);
    }
    if (step === 2 || step === 6) {
      playDrumHitBuffer(ctx, destination, kit.hits["elec-clap"], time, 1);
    }
    const isOffbeat = step % 2 === 1;
    playDrumHitBuffer(
      ctx,
      destination,
      isOffbeat ? kit.hits["hat-elec-open"] : kit.hits["hat-elec-closed"],
      time,
      1
    );
    return;
  }

  if (style === "lofi") {
    if (step === 0 || step === 3 || step === 5) {
      playDrumHitBuffer(
        ctx,
        destination,
        kit.hits["lofi-kick"],
        time,
        step === 3 ? 0.44 : 0.68
      );
    }
    if (step === 2 || step === 6 || (step === 7 && barIndex % 2 === 1)) {
      playDrumHitBuffer(
        ctx,
        destination,
        step === 7 ? kit.hits["lofi-ghost"] : kit.hits["lofi-snare"],
        time,
        1
      );
    }
    if (step % 2 === 0 || step === 7) {
      playDrumHitBuffer(ctx, destination, kit.hits["hat-lofi"], time, 1);
    }
    return;
  }

  if (style === "orchestral") {
    if (step === 0 || step === 4 || (step === 6 && barIndex % 2 === 1)) {
      playDrumHitBuffer(
        ctx,
        destination,
        step === 0 ? kit.hits["orch-timp-a"] : kit.hits["orch-timp-b"],
        time,
        step === 0 ? 0.72 : 0.54
      );
    }
    if (step === 0 && barIndex % 2 === 0) {
      playDrumHitBuffer(ctx, destination, kit.hits["orch-cym"], time, 1);
    }
    if (step === 2 || step === 6) {
      playDrumHitBuffer(ctx, destination, kit.hits["orch-roll"], time, 1);
    }
    return;
  }

  // Clean Rock Drums using pre-rendered buffers (90% fewer nodes)
  if (step === 0 && barIndex % 2 === 0) {
    playDrumHitBuffer(ctx, destination, kit.hits["hat-rock-crash"], time, 1);
  }

  const isKick =
    step === 0 || step === 4 || step === 3 || (step === 7 && barIndex % 2 === 1);
  if (isKick) {
    const kickLevel = (step === 3 || step === 7 ? 0.48 : 0.74) * grooveVel;
    playDrumHitBuffer(ctx, destination, kit.hits["rock-kick"], time, kickLevel);
  }

  const isSnareBackbeat = step === 2 || step === 6;
  const isSnareFill = step === 7 && barIndex % 4 === 3;
  const isGhostSnare = step === 5 && barIndex % 2 === 1;
  if (isSnareBackbeat || isSnareFill || isGhostSnare) {
    const hitId = isGhostSnare
      ? "rock-snare-ghost"
      : isSnareFill
        ? "rock-snare-fill"
        : "rock-snare";
    playDrumHitBuffer(ctx, destination, kit.hits[hitId], time, 1);
  }

  const isDownbeat = step % 2 === 0;
  playDrumHitBuffer(
    ctx,
    destination,
    isDownbeat ? kit.hits["hat-rock-down"] : kit.hits["hat-rock-up"],
    time,
    1
  );
}

function scheduleAcousticGuitarPluck(
  ctx: BaseAudioContext,
  destination: AudioNode,
  freq: number,
  time: number,
  panVal: number,
  options?: {
    skipWoodResonance?: boolean;
    sharedPanRouter?: (pan: number) => AudioNode;
  }
): void {
  const bank = getWaveBank(ctx);
  const oscString = ctx.createOscillator();
  const woodFilter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  oscString.setPeriodicWave(bank.acousticWood);
  oscString.frequency.setValueAtTime(freq, time);

  woodFilter.type = "lowpass";
  woodFilter.Q.value = 1.1;
  woodFilter.frequency.setValueAtTime(Math.min(2400, freq * 5.4), time);
  woodFilter.frequency.exponentialRampToValueAtTime(
    Math.max(300, freq * 1.45),
    time + 0.34
  );

  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(0.34, time + 0.008);
  env.gain.exponentialRampToValueAtTime(0.1, time + 0.28);
  env.gain.exponentialRampToValueAtTime(0.0001, time + 1.9);

  if (options?.skipWoodResonance && options.sharedPanRouter) {
    oscString
      .connect(woodFilter)
      .connect(env)
      .connect(options.sharedPanRouter(panVal));
  } else if (options?.skipWoodResonance) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    oscString.connect(woodFilter).connect(panner).connect(env).connect(destination);
  } else {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    const woodResonance = ctx.createBiquadFilter();
    woodResonance.type = "peaking";
    woodResonance.frequency.value = 215;
    woodResonance.Q.value = 1.2;
    woodResonance.gain.value = 2.4;
    oscString
      .connect(woodResonance)
      .connect(woodFilter)
      .connect(panner)
      .connect(env)
      .connect(destination);
  }

  oscString.start(time);
  oscString.stop(time + 1.95);
}

function schedulePianoNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  freq: number,
  time: number,
  panVal: number,
  options?: {
    skipHammerFilter?: boolean;
    sharedPanRouter?: (pan: number) => AudioNode;
  }
): void {
  const bank = getWaveBank(ctx);
  const oscFund = ctx.createOscillator();
  const oscOctave = ctx.createOscillator();
  const overtoneGain = ctx.createGain();
  const env = ctx.createGain();

  oscFund.setPeriodicWave(bank.pianoTone);
  oscFund.frequency.setValueAtTime(freq, time);

  oscOctave.type = "sine";
  oscOctave.frequency.setValueAtTime(freq * 2.0014, time);
  overtoneGain.gain.setValueAtTime(0.24, time);
  overtoneGain.gain.exponentialRampToValueAtTime(0.035, time + 0.54);

  const decaySec = Math.max(1.5, Math.min(2.6, 2.45 - (freq - 220) * 0.0012));

  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(0.25, time + 0.01);
  env.gain.exponentialRampToValueAtTime(0.11, time + 0.34);
  env.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

  if (options?.skipHammerFilter && options.sharedPanRouter) {
    oscFund.connect(env);
    oscOctave.connect(overtoneGain).connect(env);
    env.connect(options.sharedPanRouter(panVal));
  } else if (options?.skipHammerFilter) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    oscFund.connect(panner);
    oscOctave.connect(overtoneGain).connect(panner);
    panner.connect(env).connect(destination);
  } else {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    const hammerFilter = ctx.createBiquadFilter();
    hammerFilter.type = "lowpass";
    hammerFilter.Q.value = 0.75;
    hammerFilter.frequency.setValueAtTime(Math.min(3600, freq * 8.2), time);
    hammerFilter.frequency.exponentialRampToValueAtTime(
      Math.max(460, freq * 2.1),
      time + 0.48
    );
    oscFund.connect(hammerFilter);
    oscOctave.connect(overtoneGain).connect(hammerFilter);
    hammerFilter.connect(panner).connect(env).connect(destination);
  }

  oscFund.start(time);
  oscOctave.start(time);
  oscFund.stop(time + decaySec + 0.05);
  oscOctave.stop(time + decaySec + 0.05);
}

function scheduleViolinNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  freq: number,
  time: number,
  durationSec: number,
  panVal: number,
  options?: {
    skipStaticFilters?: boolean;
    sharedVibratoLfo?: OscillatorNode;
    sharedPanRouter?: (pan: number) => AudioNode;
  }
): void {
  const bank = getWaveBank(ctx);
  const oscBow = ctx.createOscillator();
  const oscWarm = ctx.createOscillator();
  const warmGain = ctx.createGain();
  const localVibratoLfo = options?.sharedVibratoLfo
    ? null
    : ctx.createOscillator();
  const vibratoDepth = ctx.createGain();
  const env = ctx.createGain();

  const safeDur = Math.max(1.0, durationSec);

  oscBow.setPeriodicWave(bank.warmViolin);
  oscBow.frequency.setValueAtTime(freq * 0.996, time);
  oscBow.frequency.exponentialRampToValueAtTime(freq, time + 0.048);

  oscWarm.type = "triangle";
  oscWarm.frequency.setValueAtTime(freq * 1.0018, time);
  warmGain.gain.value = 0.52;

  vibratoDepth.gain.setValueAtTime(0.4, time);
  vibratoDepth.gain.linearRampToValueAtTime(4.8, time + Math.min(0.55, safeDur * 0.42));
  if (localVibratoLfo) {
    localVibratoLfo.type = "sine";
    localVibratoLfo.frequency.setValueAtTime(5.2, time);
    localVibratoLfo.connect(vibratoDepth);
  } else {
    options!.sharedVibratoLfo!.connect(vibratoDepth);
  }
  vibratoDepth.connect(oscBow.frequency);
  vibratoDepth.connect(oscWarm.frequency);

  const attackEnd = time + Math.min(0.36, safeDur * 0.34);
  const releaseStart = Math.max(attackEnd + 0.05, time + safeDur - 0.34);

  env.gain.setValueAtTime(0.0001, time);
  env.gain.exponentialRampToValueAtTime(0.21, attackEnd);
  env.gain.setValueAtTime(0.18, releaseStart);
  env.gain.exponentialRampToValueAtTime(0.0001, time + safeDur);

  if (options?.skipStaticFilters && options.sharedPanRouter) {
    oscBow.connect(env);
    oscWarm.connect(warmGain).connect(env);
    env.connect(options.sharedPanRouter(panVal));
  } else if (options?.skipStaticFilters) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    oscBow.connect(panner);
    oscWarm.connect(warmGain).connect(panner);
    panner.connect(env).connect(destination);
  } else {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, time);
    const formantFilter = ctx.createBiquadFilter();
    formantFilter.type = "peaking";
    formantFilter.frequency.value = 1750;
    formantFilter.Q.value = 1.2;
    formantFilter.gain.value = 2.2;

    const bodyLowpass = ctx.createBiquadFilter();
    bodyLowpass.type = "lowpass";
    bodyLowpass.frequency.setValueAtTime(2250, time);
    bodyLowpass.Q.value = 0.72;

    oscBow.connect(formantFilter);
    oscWarm.connect(warmGain).connect(formantFilter);
    formantFilter.connect(bodyLowpass).connect(panner).connect(env).connect(destination);
  }

  oscBow.start(time);
  oscWarm.start(time);
  localVibratoLfo?.start(time);
  oscBow.stop(time + safeDur + 0.05);
  oscWarm.stop(time + safeDur + 0.05);
  localVibratoLfo?.stop(time + safeDur + 0.05);
}

function configureStudioFinishChain(
  ctx: BaseAudioContext,
  finish: StudioFinish,
  input: AudioNode,
  output: AudioNode
): {
  lowpass: BiquadFilterNode;
  warmth: BiquadFilterNode;
  air: BiquadFilterNode;
} {
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.Q.value = 0.7;

  const warmth = ctx.createBiquadFilter();
  warmth.type = "lowshelf";
  warmth.frequency.value = 160;

  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 6200;

  applyStudioFinishSettings(finish, lowpass, warmth, air);

  input.connect(warmth).connect(air).connect(lowpass).connect(output);
  return { lowpass, warmth, air };
}

function applyStudioFinishSettings(
  finish: StudioFinish,
  lowpass: BiquadFilterNode,
  warmth: BiquadFilterNode,
  air: BiquadFilterNode,
  now?: number
): void {
  const setVal = (param: AudioParam, v: number) => {
    if (now !== undefined) {
      param.setTargetAtTime(v, now, 0.1);
    } else {
      param.value = v;
    }
  };

  if (finish === "retro-lofi") {
    setVal(lowpass.frequency, 3200);
    setVal(warmth.gain, 2.2);
    setVal(air.gain, -3.5);
  } else if (finish === "deep-space") {
    setVal(lowpass.frequency, 15500);
    setVal(warmth.gain, 1.4);
    setVal(air.gain, 1.8);
  } else {
    setVal(lowpass.frequency, 18000);
    setVal(warmth.gain, 0.4);
    setVal(air.gain, 1.2);
  }
}

class SolarisSynthEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private finishLowpass: BiquadFilterNode | null = null;
  private finishWarmth: BiquadFilterNode | null = null;
  private finishAir: BiquadFilterNode | null = null;
  private graphBuilt = false;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private subFilter: BiquadFilterNode | null = null;
  private subBus: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windPanner: StereoPannerNode | null = null;
  private windBus: GainNode | null = null;
  private arpBus: GainNode | null = null;
  private sonarBus: GainNode | null = null;
  private guitarBus: GainNode | null = null;
  private guitarAmpIn: AudioNode | null = null;
  private acousticGuitarBus: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private violinBus: GainNode | null = null;
  private bassBus: GainNode | null = null;
  private fluteBus: GainNode | null = null;
  private drumsBus: GainNode | null = null;
  private drumNoiseBuffer: AudioBuffer | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private panLfo: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private subOscs: OscillatorNode[] = [];
  private padOscs: OscillatorNode[] = [];

  // Persistent preview chain reusing shared convolver + chunked phrase scheduler
  private previewBuilt = false;
  private previewInputBus: GainNode | null = null;
  private previewWetGain: GainNode | null = null;
  private previewMasterGain: GainNode | null = null;
  private previewFinishLowpass: BiquadFilterNode | null = null;
  private previewFinishWarmth: BiquadFilterNode | null = null;
  private previewFinishAir: BiquadFilterNode | null = null;
  private activePreviewVoiceGain: GainNode | null = null;
  private activePreviewSources: AudioScheduledSourceNode[] = [];
  private previewTimers: number[] = [];
  private previewSessionId = 0;

  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private stopTeardownTimer: number | null = null;
  private duckRestoreTimer: number | null = null;
  private isPlaying = false;
  private params: SynthParams = { ...DEFAULT_SYNTH_PARAMS };
  private currentChordIdx = 0;
  private currentArpIdx = 0;
  private currentStepInBar = 0;
  private sonarStepIdx = 0;

  // Direct Web Audio track buffer player (reliable across iframe CSP & autoplay rules)
  private trackGain: GainNode | null = null;
  private trackSource: AudioBufferSourceNode | null = null;
  private trackBuffer: AudioBuffer | null = null;
  private trackLoop = true;
  private trackVolume = DEFAULT_SYNTH_PARAMS.masterVolume;
  private trackStartedAtCtxTime = 0;
  private trackOffsetSec = 0;
  private trackPlaying = false;
  private trackProgressTimer: number | null = null;
  private trackProgressCallback: ((currentSec: number, durationSec: number) => void) | null = null;
  private trackEndedCallback: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.84;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 14;
      compressor.ratio.value = 2.8;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.2;
      this.compressor = compressor;

      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.0005;
      limiter.release.value = 0.06;
      this.limiter = limiter;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      const finish = configureStudioFinishChain(
        this.ctx,
        this.params.studioFinish,
        this.masterGain,
        compressor
      );
      this.finishLowpass = finish.lowpass;
      this.finishWarmth = finish.warmth;
      this.finishAir = finish.air;

      compressor.connect(limiter);
      limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      if (typeof window !== "undefined") {
        const autoResume = () => {
          if (this.ctx && this.ctx.state === "suspended") {
            void this.ctx.resume().catch(() => undefined);
          }
        };
        window.addEventListener("pointerdown", autoResume, { capture: true, passive: true });
        window.addEventListener("keydown", autoResume, { capture: true, passive: true });
      }
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getParams(): SynthParams {
    return { ...this.params };
  }

  public getExistingContext(): AudioContext | null {
    return this.ctx;
  }

  public unlockAudio(): AudioContext {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }
    try {
      const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    return ctx;
  }

  public async decodeAudioBlobToBuffer(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const raw = await blob.arrayBuffer();
    let timerId: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        ctx.decodeAudioData(raw),
        new Promise<never>((_, reject) => {
          timerId = setTimeout(
            () => reject(new Error("DECODE_AUDIO_TIMEOUT")),
            3000
          );
        }),
      ]);
    } finally {
      if (timerId !== undefined) clearTimeout(timerId);
    }
  }

  private ensureTrackGain(ctx: AudioContext): GainNode {
    if (!this.trackGain) {
      this.trackGain = ctx.createGain();
      this.trackGain.gain.value = this.trackVolume;
      if (this.analyser) {
        this.trackGain.connect(this.analyser);
      } else {
        this.trackGain.connect(ctx.destination);
      }
    }
    return this.trackGain;
  }

  private clearTrackProgressTimer(): void {
    if (this.trackProgressTimer !== null) {
      window.clearInterval(this.trackProgressTimer);
      this.trackProgressTimer = null;
    }
  }

  private stopTrackSourceOnly(): void {
    this.clearTrackProgressTimer();
    const src = this.trackSource;
    this.trackSource = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
  }

  public getTrackOffsetSeconds(): number {
    if (!this.trackBuffer) return 0;
    if (!this.trackPlaying || !this.ctx) return this.trackOffsetSec;
    const elapsed =
      this.trackOffsetSec + Math.max(0, this.ctx.currentTime - this.trackStartedAtCtxTime);
    const dur = this.trackBuffer.duration;
    if (dur <= 0) return 0;
    return this.trackLoop ? elapsed % dur : Math.min(dur, elapsed);
  }

  public isTrackPlaying(): boolean {
    return this.trackPlaying;
  }

  public playTrackBuffer(
    buffer: AudioBuffer,
    options: {
      offsetSeconds?: number;
      loop: boolean;
      volume: number;
      onProgress?: (currentSec: number, durationSec: number) => void;
      onEnded?: () => void;
    }
  ): void {
    this.stop();
    this.stopTrackSourceOnly();

    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }

    const trackGain = this.ensureTrackGain(ctx);
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    this.trackBuffer = buffer;
    this.trackLoop = options.loop;
    this.trackVolume = Number.isFinite(options.volume) ? options.volume : 0.75;
    this.trackProgressCallback = options.onProgress ?? null;
    this.trackEndedCallback = options.onEnded ?? null;

    const dur = Math.max(0.05, buffer.duration);
    const rawOffset = options.offsetSeconds ?? 0;
    const startOffset = Math.max(0, Math.min(dur - 0.02, rawOffset));

    const safeVolume = Math.max(0, this.trackVolume);
    trackGain.gain.cancelScheduledValues(ctx.currentTime);
    trackGain.gain.setValueAtTime(safeVolume, ctx.currentTime);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = this.trackLoop;
    src.loopStart = 0;
    src.loopEnd = buffer.duration;
    src.connect(trackGain);

    this.trackSource = src;
    this.trackOffsetSec = startOffset;
    this.trackStartedAtCtxTime = ctx.currentTime;
    this.trackPlaying = true;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (this.trackPlaying && this.trackSource === src && this.ctx) {
            this.trackStartedAtCtxTime = this.ctx.currentTime;
            trackGain.gain.cancelScheduledValues(this.ctx.currentTime);
            trackGain.gain.setValueAtTime(
              Math.max(0, this.trackVolume),
              this.ctx.currentTime
            );
          }
        })
        .catch(() => undefined);
    }

    src.onended = () => {
      if (this.trackSource !== src) return;
      this.trackSource = null;
      this.trackPlaying = false;
      this.trackOffsetSec = 0;
      this.clearTrackProgressTimer();
      this.trackProgressCallback?.(0, dur);
      this.trackEndedCallback?.();
    };

    src.start(0, startOffset);
    this.trackProgressCallback?.(startOffset, dur);

    this.trackProgressTimer = window.setInterval(() => {
      if (!this.trackPlaying || !this.ctx || !this.trackBuffer) return;
      const elapsed =
        this.trackOffsetSec + Math.max(0, this.ctx.currentTime - this.trackStartedAtCtxTime);
      const total = this.trackBuffer.duration;
      const displayTime =
        this.trackLoop && total > 0 ? elapsed % total : Math.min(total, elapsed);
      this.trackProgressCallback?.(displayTime, total);
    }, 220);
  }

  public pauseTrackBuffer(): void {
    if (this.trackPlaying && this.trackBuffer && this.ctx) {
      this.trackOffsetSec = this.getTrackOffsetSeconds();
    }
    this.stopTrackSourceOnly();
    this.trackPlaying = false;
  }

  public stopTrackBuffer(): void {
    this.stopTrackSourceOnly();
    this.trackPlaying = false;
    this.trackOffsetSec = 0;
    this.trackBuffer = null;
  }

  public seekTrackBuffer(seconds: number): void {
    if (!this.trackBuffer) return;
    const dur = this.trackBuffer.duration;
    const safeSec = Math.max(0, Math.min(Math.max(0, dur - 0.02), seconds));
    this.trackOffsetSec = safeSec;
    if (this.trackPlaying) {
      this.playTrackBuffer(this.trackBuffer, {
        offsetSeconds: safeSec,
        loop: this.trackLoop,
        volume: this.trackVolume,
        onProgress: this.trackProgressCallback ?? undefined,
        onEnded: this.trackEndedCallback ?? undefined,
      });
    } else {
      this.trackProgressCallback?.(safeSec, dur);
    }
  }

  public setTrackLoop(loop: boolean): void {
    this.trackLoop = loop;
    if (this.trackSource) {
      this.trackSource.loop = loop;
    }
  }

  public setTrackVolume(volume: number): void {
    this.trackVolume = volume;
    if (this.trackGain && this.ctx) {
      this.trackGain.gain.setTargetAtTime(
        Math.max(0, volume),
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public start(initialParams?: SynthParams): void {
    this.pauseTrackBuffer();
    if (this.stopTeardownTimer !== null) {
      window.clearTimeout(this.stopTeardownTimer);
      this.stopTeardownTimer = null;
    }
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    this.fadeOutActivePreviewVoice();

    const ctx = this.ensureContext();
    const needsResume = ctx.state !== "running";
    const resumePromise = needsResume
      ? ctx.resume().catch(() => undefined)
      : null;

    const nextSafeParams = initialParams
      ? sanitizeEngineParams(initialParams)
      : sanitizeEngineParams(this.params);
    const targetMasterGain = Math.max(0.02, nextSafeParams.masterVolume * 0.72);

    if (this.isPlaying) {
      this.updateParams(nextSafeParams);
      if (this.padOscs.length === 0) {
        this.ensurePersistentGraph(ctx);
        this.startContinuousSources(ctx);
      }
      if (this.schedulerTimer === null) {
        this.scheduleLoop(false);
      }
      if (this.masterGain) {
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(
          Math.max(0.0001, this.masterGain.gain.value),
          now
        );
        this.masterGain.gain.linearRampToValueAtTime(targetMasterGain, now + 0.14);
      }
      if (resumePromise) {
        void resumePromise.then(() => {
          if (!this.isPlaying || !this.ctx) return;
          const t = this.ctx.currentTime;
          if (this.masterGain) {
            this.masterGain.gain.cancelScheduledValues(t);
            this.masterGain.gain.setValueAtTime(
              Math.max(0.0001, this.masterGain.gain.value),
              t
            );
            this.masterGain.gain.linearRampToValueAtTime(targetMasterGain, t + 0.12);
          }
          if (this.nextNoteTime < t - 0.05) {
            this.scheduleLoop(false);
          }
        });
      }
      return;
    }

    this.params = nextSafeParams;
    this.ensurePersistentGraph(ctx);
    this.stopContinuousSources();
    this.applyGraphParams(ctx.currentTime, true);
    this.startContinuousSources(ctx);
    this.isPlaying = true;

    const now = ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.0001, now);
      this.masterGain.gain.linearRampToValueAtTime(targetMasterGain, now + 0.18);
    }

    this.scheduleLoop(true);

    if (resumePromise) {
      void resumePromise.then(() => {
        if (!this.isPlaying || !this.ctx) return;
        const t = this.ctx.currentTime;
        if (this.masterGain) {
          this.masterGain.gain.cancelScheduledValues(t);
          this.masterGain.gain.setValueAtTime(
            Math.max(0.0001, this.masterGain.gain.value),
            t
          );
          this.masterGain.gain.linearRampToValueAtTime(targetMasterGain, t + 0.14);
        }
        if (this.nextNoteTime < t - 0.05) {
          this.nextNoteTime = t + 0.025;
        }
      });
    }
  }

  public stop(): void {
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    if (!this.isPlaying || !this.ctx || !this.masterGain) {
      this.isPlaying = false;
      this.clearTimers();
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now
    );
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);

    this.isPlaying = false;
    this.clearTimers();

    if (this.stopTeardownTimer !== null) {
      window.clearTimeout(this.stopTeardownTimer);
    }
    this.stopTeardownTimer = window.setTimeout(() => {
      this.stopTeardownTimer = null;
      if (!this.isPlaying) {
        this.stopContinuousSources();
      }
    }, 320);
  }

  private ensureCachedBuffers(ctx: AudioContext): void {
    if (!this.drumNoiseBuffer) {
      this.drumNoiseBuffer = createDrumNoiseBuffer(ctx);
    }
    getWaveBank(ctx);
  }

  private ensurePreviewChain(ctx: AudioContext): void {
    if (this.previewBuilt) return;
    this.ensureCachedBuffers(ctx);
    const outputTarget =
      this.limiter ?? this.compressor ?? this.analyser ?? ctx.destination;

    this.previewInputBus = ctx.createGain();
    const finishRouter = ctx.createGain();
    this.previewMasterGain = ctx.createGain();
    this.previewMasterGain.gain.value = 0.72;

    const previewConvolver = ctx.createConvolver();
    previewConvolver.buffer = createSpaceImpulseBuffer(ctx, 1.35, 2.6);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;
    this.previewWetGain = wetGain;

    this.previewInputBus.connect(finishRouter);
    this.previewInputBus.connect(previewConvolver);
    previewConvolver.connect(wetGain).connect(finishRouter);

    const finish = configureStudioFinishChain(
      ctx,
      this.params.studioFinish,
      finishRouter,
      this.previewMasterGain
    );
    this.previewFinishLowpass = finish.lowpass;
    this.previewFinishWarmth = finish.warmth;
    this.previewFinishAir = finish.air;

    this.previewMasterGain.connect(outputTarget);
    this.previewBuilt = true;
  }

  private clearPreviewTimers(): void {
    if (this.previewTimers.length > 0) {
      this.previewTimers.forEach((id) => window.clearTimeout(id));
      this.previewTimers = [];
    }
  }

  private schedulePreviewStep(
    sessionId: number,
    delayMs: number,
    fn: () => void
  ): void {
    const id = window.setTimeout(() => {
      if (this.previewSessionId !== sessionId || !this.ctx) return;
      fn();
    }, Math.max(0, Math.round(delayMs)));
    this.previewTimers.push(id);
  }

  private fadeOutActivePreviewVoice(): void {
    this.previewSessionId++;
    this.clearPreviewTimers();

    if (!this.ctx) {
      this.activePreviewVoiceGain = null;
      this.activePreviewSources = [];
      return;
    }

    const voiceToStop = this.activePreviewVoiceGain;
    const sourcesToStop = this.activePreviewSources;
    this.activePreviewVoiceGain = null;
    this.activePreviewSources = [];

    if (!voiceToStop) return;

    const t = this.ctx.currentTime;
    try {
      voiceToStop.gain.cancelScheduledValues(t);
      voiceToStop.gain.setValueAtTime(
        Math.max(0.0001, voiceToStop.gain.value),
        t
      );
      voiceToStop.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);

      const stopAt = t + 0.045;
      sourcesToStop.forEach((src) => {
        try {
          src.stop(stopAt);
        } catch {
          // ignore already-stopped nodes
        }
      });

      window.setTimeout(() => {
        try {
          voiceToStop.disconnect();
        } catch {
          // ignore
        }
      }, 90);
    } catch {
      // ignore
    }
  }

  public stopPreview(): void {
    if (!this.ctx) return;
    this.fadeOutActivePreviewVoice();

    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    if (this.isPlaying && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.02, this.params.masterVolume * 0.65),
        this.ctx.currentTime,
        0.16
      );
    }
  }

  public async previewInstrument(
    instrument: PreviewInstrumentId
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }

    this.ensurePreviewChain(ctx);
    this.fadeOutActivePreviewVoice();
    const sessionId = this.previewSessionId;

    if (this.isPlaying && this.masterGain) {
      const tNow = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(tNow);
      this.masterGain.gain.setTargetAtTime(0.05, tNow, 0.04);

      if (this.duckRestoreTimer !== null) {
        window.clearTimeout(this.duckRestoreTimer);
      }
      this.duckRestoreTimer = window.setTimeout(() => {
        this.duckRestoreTimer = null;
        if (this.isPlaying && this.ctx && this.masterGain) {
          this.masterGain.gain.setTargetAtTime(
            Math.max(0.02, this.params.masterVolume * 0.65),
            this.ctx.currentTime,
            0.2
          );
        }
      }, 2400);
    }

    // 55ms audio lookahead guarantees initial transients never miss currentTime during click UI work
    const now = ctx.currentTime + 0.055;
    const baseVol = Math.max(0.42, Math.min(0.95, this.params.masterVolume));

    const gainMultiplier: Record<PreviewInstrumentId, number> = {
      guitar: 0.78,
      bass: 0.9,
      flute: 0.94,
      drums: 0.72,
      piano: 0.86,
      violin: 0.95,
      acousticGuitar: 0.9,
      pad: 0.88,
      sub: 0.86,
      wind: 0.9,
      sonar: 0.92,
      arp: 0.88,
    };

    if (this.previewMasterGain) {
      this.previewMasterGain.gain.cancelScheduledValues(now);
      this.previewMasterGain.gain.setTargetAtTime(
        baseVol * gainMultiplier[instrument],
        now,
        0.015
      );
    }

    const wetLevel =
      instrument === "sonar"
        ? 0.44
        : instrument === "guitar"
          ? 0.2
          : instrument === "drums" || instrument === "bass" || instrument === "sub"
            ? 0.14
            : 0.25;
    const wetGain = this.previewWetGain!;
    wetGain.gain.cancelScheduledValues(now);
    wetGain.gain.setTargetAtTime(wetLevel, now, 0.015);

    if (
      this.previewFinishLowpass &&
      this.previewFinishWarmth &&
      this.previewFinishAir
    ) {
      applyStudioFinishSettings(
        this.params.studioFinish,
        this.previewFinishLowpass,
        this.previewFinishWarmth,
        this.previewFinishAir,
        now
      );
    }

    const inputBus = ctx.createGain();
    inputBus.gain.setValueAtTime(0.0001, now);
    inputBus.gain.exponentialRampToValueAtTime(1.0, now + 0.015);
    inputBus.connect(this.previewInputBus!);
    this.activePreviewVoiceGain = inputBus;

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[0];

    if (instrument === "guitar") {
      const ampIn = createRockGuitarAmpChain(ctx, inputBus);
      const root = chord[0];
      const events: Array<{
        offset: number;
        freq: number;
        kind: "power-chord" | "palm-mute" | "lead";
        pan: number;
      }> = [
        { offset: 0, freq: root, kind: "power-chord", pan: -0.18 },
        { offset: 0.36, freq: root, kind: "palm-mute", pan: -0.1 },
        { offset: 0.54, freq: root, kind: "palm-mute", pan: 0.1 },
        { offset: 0.76, freq: chord[1], kind: "power-chord", pan: 0.16 },
        { offset: 1.14, freq: prog.scalePool[2].freq, kind: "lead", pan: -0.12 },
        { offset: 1.5, freq: prog.scalePool[4].freq, kind: "lead", pan: 0.18 },
      ];
      scheduleRockGuitarHit(ctx, ampIn, events[0].freq, now, events[0].kind, events[0].pan);
      events.slice(1).forEach((ev) => {
        this.schedulePreviewStep(sessionId, Math.max(0, ev.offset * 1000 - 110), () => {
          scheduleRockGuitarHit(ctx, ampIn, ev.freq, now + ev.offset, ev.kind, ev.pan);
        });
      });
      return;
    }

    if (instrument === "bass") {
      const notes = [
        { offset: 0, freq: chord[0], dur: 0.38 },
        { offset: 0.4, freq: chord[1], dur: 0.24 },
        { offset: 0.66, freq: chord[2], dur: 0.36 },
        { offset: 1.06, freq: chord[0] * 2, dur: 0.36 },
        { offset: 1.46, freq: chord[0], dur: 0.65 },
      ];
      scheduleBassNote(ctx, inputBus, notes[0].freq, now, notes[0].dur);
      notes.slice(1).forEach((n) => {
        this.schedulePreviewStep(sessionId, Math.max(0, n.offset * 1000 - 110), () => {
          scheduleBassNote(ctx, inputBus, n.freq, now + n.offset, n.dur);
        });
      });
      return;
    }

    if (instrument === "flute") {
      const noiseBuf = this.drumNoiseBuffer!;
      const notes = [
        { offset: 0, freq: prog.scalePool[0].freq, dur: 0.58, pan: -0.16 },
        { offset: 0.54, freq: prog.scalePool[2].freq, dur: 0.64, pan: 0.04 },
        { offset: 1.14, freq: prog.scalePool[4].freq, dur: 1.05, pan: 0.18 },
      ];
      scheduleFluteNote(ctx, inputBus, noiseBuf, notes[0].freq, now, notes[0].dur, notes[0].pan);
      notes.slice(1).forEach((n) => {
        this.schedulePreviewStep(sessionId, Math.max(0, n.offset * 1000 - 120), () => {
          scheduleFluteNote(
            ctx,
            inputBus,
            noiseBuf,
            n.freq,
            now + n.offset,
            n.dur,
            n.pan
          );
        });
      });
      return;
    }

    if (instrument === "drums") {
      const noiseBuf = this.drumNoiseBuffer!;
      const stepTime = Math.max(
        0.15,
        Math.min(0.22, 60 / Math.max(55, this.params.tempoBpm) / 2)
      );
      const rhythmStyle = this.params.rhythmStyle;
      // Schedule only first 2 steps immediately; remaining steps arrive 110ms ahead of playback
      for (let step = 0; step < 2; step++) {
        scheduleDrumStepForStyle(
          ctx,
          inputBus,
          noiseBuf,
          rhythmStyle,
          step % 8,
          0,
          now + step * stepTime
        );
      }
      for (let step = 2; step < 10; step++) {
        const barIdx = step < 8 ? 0 : 3;
        const stepOffsetMs = Math.max(0, step * stepTime * 1000 - 110);
        this.schedulePreviewStep(sessionId, stepOffsetMs, () => {
          scheduleDrumStepForStyle(
            ctx,
            inputBus,
            noiseBuf,
            rhythmStyle,
            step % 8,
            barIdx,
            now + step * stepTime
          );
        });
      }
      return;
    }

    if (instrument === "piano") {
      // Broken chord roll (two notes immediately, two slightly later) + singing response
      const roll = [chord[0], chord[1] * 2, chord[2] * 2, chord[4] * 2];
      roll.slice(0, 2).forEach((freq, idx) => {
        schedulePianoNote(ctx, inputBus, freq, now + idx * 0.11, -0.25 + idx * 0.16);
      });
      this.schedulePreviewStep(sessionId, 110, () => {
        roll.slice(2).forEach((freq, i) => {
          const idx = i + 2;
          schedulePianoNote(
            ctx,
            inputBus,
            freq,
            now + idx * 0.11,
            -0.25 + idx * 0.16
          );
        });
      });
      const response = [
        { offset: 0.78, freq: prog.scalePool[2].freq, pan: 0.12 },
        { offset: 1.16, freq: prog.scalePool[4].freq, pan: 0.2 },
        { offset: 1.54, freq: prog.scalePool[3].freq, pan: -0.05 },
      ];
      response.forEach((n) => {
        this.schedulePreviewStep(sessionId, Math.max(0, n.offset * 1000 - 120), () => {
          schedulePianoNote(ctx, inputBus, n.freq, now + n.offset, n.pan);
        });
      });
      return;
    }

    if (instrument === "violin") {
      const notes = [
        { offset: 0, freq: prog.scalePool[0].freq, dur: 0.76, pan: -0.18 },
        { offset: 0.62, freq: prog.scalePool[2].freq, dur: 0.78, pan: 0.05 },
        { offset: 1.24, freq: prog.scalePool[4].freq, dur: 1.02, pan: 0.2 },
      ];
      scheduleViolinNote(ctx, inputBus, notes[0].freq, now, notes[0].dur, notes[0].pan);
      notes.slice(1).forEach((n) => {
        this.schedulePreviewStep(sessionId, Math.max(0, n.offset * 1000 - 120), () => {
          scheduleViolinNote(
            ctx,
            inputBus,
            n.freq,
            now + n.offset,
            n.dur,
            n.pan
          );
        });
      });
      return;
    }

    if (instrument === "acousticGuitar") {
      const pattern = [
        chord[0] * 2,
        chord[2] * 2,
        chord[1] * 2,
        chord[4] * 2,
        chord[2] * 2,
        chord[3] * 2,
        chord[0] * 4,
      ];
      scheduleAcousticGuitarPluck(ctx, inputBus, pattern[0], now, -0.16);
      pattern.slice(1).forEach((freq, i) => {
        const idx = i + 1;
        this.schedulePreviewStep(sessionId, Math.max(0, idx * 230 - 110), () => {
          scheduleAcousticGuitarPluck(
            ctx,
            inputBus,
            freq,
            now + idx * 0.23,
            idx % 2 === 0 ? -0.16 : 0.18
          );
        });
      });
      return;
    }

    if (instrument === "arp") {
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      const dlLP = ctx.createBiquadFilter();
      dlLP.type = "lowpass";
      dlLP.frequency.value = 2200;
      delay.connect(dlLP).connect(fb).connect(delay);
      delay.connect(inputBus);

      const motif = buildMelodySequence(
        this.params.progressionIndex,
        this.params.arpPatternMode,
        this.params.melodySeed
      );
      const waveType = this.params.synthTimbre === "fm-bells" ? "sine" : "triangle";

      const triggerMotifNote = (noteFreq: number, idx: number, t: number) => {
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const overG = ctx.createGain();
        const env = ctx.createGain();
        const pan = ctx.createStereoPanner();
        osc.type = waveType;
        osc.frequency.setValueAtTime(noteFreq, t);
        over.type = "sine";
        over.frequency.setValueAtTime(noteFreq * 2, t);
        overG.gain.value = 0.22;
        pan.pan.setValueAtTime(idx % 2 === 0 ? -0.3 : 0.3, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.24, t + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(pan);
        over.connect(overG).connect(pan);
        pan.connect(env);
        env.connect(inputBus);
        env.connect(delay);
        osc.start(t);
        over.start(t);
        osc.stop(t + 0.46);
        over.stop(t + 0.46);
        this.activePreviewSources.push(osc, over);
      };

      if (motif.length > 0) {
        triggerMotifNote(motif[0].freq, 0, now);
      }
      motif.slice(1).forEach((note, i) => {
        const idx = i + 1;
        this.schedulePreviewStep(sessionId, Math.max(0, idx * 210 - 110), () => {
          triggerMotifNote(note.freq, idx, now + idx * 0.21);
        });
      });
      return;
    }

    if (instrument === "sonar") {
      const triggerSonarPing = (idx: number, t: number) => {
        const note = prog.scalePool[(idx * 2 + 1) % prog.scalePool.length];
        const osc = ctx.createOscillator();
        const harm = ctx.createOscillator();
        const harmG = ctx.createGain();
        const env = ctx.createGain();
        const pan = ctx.createStereoPanner();
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq * 2, t);
        harm.type = "sine";
        harm.frequency.setValueAtTime(note.freq * 4, t);
        harmG.gain.value = 0.14;
        pan.pan.setValueAtTime(idx === 1 ? 0.6 : -0.6, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.24, t + 0.018);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
        osc.connect(pan);
        harm.connect(harmG).connect(pan);
        pan.connect(env).connect(inputBus);
        osc.start(t);
        harm.start(t);
        osc.stop(t + 0.9);
        harm.stop(t + 0.9);
        this.activePreviewSources.push(osc, harm);
      };
      triggerSonarPing(0, now);
      [1, 2].forEach((idx) => {
        this.schedulePreviewStep(sessionId, Math.max(0, idx * 620 - 120), () => {
          triggerSonarPing(idx, now + idx * 0.62);
        });
      });
      return;
    }

    if (instrument === "wind") {
      const noiseBuf = this.drumNoiseBuffer!;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 2.4;
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 1.05);
      bp.frequency.exponentialRampToValueAtTime(340, now + 2.15);
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(-0.65, now);
      pan.pan.linearRampToValueAtTime(0.65, now + 2.1);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.32, now + 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      src.connect(bp).connect(pan).connect(env).connect(inputBus);
      src.start(now);
      src.stop(now + 2.25);
      this.activePreviewSources.push(src);
      return;
    }

    if (instrument === "sub") {
      const baseFreq = normalizeGuitarRegister(chord[0], 50, 92);
      const subOsc = ctx.createOscillator();
      const fifthOsc = ctx.createOscillator();
      const fifthG = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      subOsc.type = "sine";
      subOsc.frequency.setValueAtTime(baseFreq, now);
      fifthOsc.type = "triangle";
      fifthOsc.frequency.setValueAtTime(baseFreq * 1.5, now);
      fifthG.gain.value = 0.22;
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(260, now);
      lp.frequency.linearRampToValueAtTime(420, now + 0.9);
      lp.frequency.linearRampToValueAtTime(190, now + 2.1);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.45, now + 0.35);
      env.gain.setValueAtTime(0.38, now + 1.5);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      subOsc.connect(lp);
      fifthOsc.connect(fifthG).connect(lp);
      lp.connect(env).connect(inputBus);
      subOsc.start(now);
      fifthOsc.start(now);
      subOsc.stop(now + 2.25);
      fifthOsc.stop(now + 2.25);
      this.activePreviewSources.push(subOsc, fifthOsc);
      return;
    }

    // Pad preview honoring active synthTimbre with stereo chorus and warm analog waves
    const timbre = this.params.synthTimbre;
    const waveBank = getWaveBank(ctx);
    const padChorus = createStereoChorusChain(ctx, inputBus, now + 2.3);
    this.activePreviewSources.push(padChorus.lfo);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(
      timbre === "orbital-bass" ? 320 : 540,
      now
    );
    filter.frequency.linearRampToValueAtTime(
      Math.max(1100, this.params.filterCutoff),
      now + 0.75
    );
    filter.connect(padChorus.input);

    chord.slice(0, 4).forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      const env = ctx.createGain();

      if (timbre === "fm-bells") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * 2, now);
        shimmer.type = "sine";
        shimmer.frequency.setValueAtTime(freq * 4, now);
        shimmerGain.gain.setValueAtTime(0.28, now);
        shimmerGain.gain.exponentialRampToValueAtTime(0.05, now + 1.4);
      } else if (timbre === "space-organ") {
        osc.setPeriodicWave(waveBank.warmOrgan);
        osc.frequency.setValueAtTime(freq, now);
        shimmer.type = "sine";
        shimmer.frequency.setValueAtTime(freq * 2, now);
        shimmerGain.gain.value = 0.35;
      } else if (timbre === "orbital-bass") {
        osc.setPeriodicWave(waveBank.warmSaw);
        osc.frequency.setValueAtTime(freq * 0.5, now);
        shimmer.type = "triangle";
        shimmer.frequency.setValueAtTime(freq, now);
        shimmerGain.gain.value = 0.32;
      } else {
        if (idx % 2 === 0) {
          osc.setPeriodicWave(waveBank.warmSaw);
        } else {
          osc.type = "triangle";
        }
        osc.frequency.setValueAtTime(freq, now);
        shimmer.type = "triangle";
        shimmer.frequency.setValueAtTime(freq * 1.004, now);
        shimmerGain.gain.value = 0.38;
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(
        timbre === "fm-bells" ? 0.24 : 0.2,
        now + (timbre === "fm-bells" ? 0.04 : 0.32)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);
      osc.connect(env);
      shimmer.connect(shimmerGain).connect(env);
      env.connect(filter);
      osc.start(now);
      shimmer.start(now);
      osc.stop(now + 2.2);
      shimmer.stop(now + 2.2);
      this.activePreviewSources.push(osc, shimmer);
    });
  }

  public updateParams(next: Partial<SynthParams>): void {
    const prevTempo = this.params.tempoBpm;
    const prevProg = this.params.progressionIndex;
    const prevTimbre = this.params.synthTimbre;
    this.params = sanitizeEngineParams({ ...this.params, ...next });

    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;

    if (next.synthTimbre !== undefined && next.synthTimbre !== prevTimbre) {
      this.rebuildPadOscs(this.ctx);
    }

    this.applyGraphParams(now);

    if (next.progressionIndex !== undefined && next.progressionIndex !== prevProg) {
      this.currentChordIdx = 0;
      this.applyCurrentChord(now);
    }

    if (next.tempoBpm !== undefined && next.tempoBpm !== prevTempo) {
      const syncedDelay = computeSyncedDelayTime(this.params.tempoBpm);
      if (this.delayL) this.delayL.delayTime.setTargetAtTime(syncedDelay, now, 0.1);
      if (this.delayR) this.delayR.delayTime.setTargetAtTime(syncedDelay, now, 0.1);
      this.scheduleLoop(false);
    }
  }

  private applyGraphParams(now: number, skipMasterGain = false): void {
    if (this.finishLowpass && this.finishWarmth && this.finishAir) {
      applyStudioFinishSettings(
        this.params.studioFinish,
        this.finishLowpass,
        this.finishWarmth,
        this.finishAir,
        now
      );
    }

    if (this.padFilter) {
      this.padFilter.frequency.setTargetAtTime(
        this.params.filterCutoff,
        now,
        0.12
      );
      this.padFilter.Q.setTargetAtTime(
        this.params.synthTimbre === "orbital-bass" ? 2.6 : 1.8,
        now,
        0.08
      );
    }
    if (this.dryGain && this.wetGain) {
      const wet = this.params.reverbMix;
      const spaceMult =
        this.params.studioFinish === "deep-space"
          ? 1.2
          : this.params.studioFinish === "retro-lofi"
            ? 0.85
            : 1.0;
      this.wetGain.gain.setTargetAtTime(wet * 0.88 * spaceMult, now, 0.12);
      this.dryGain.gain.setTargetAtTime(1 - wet * 0.42, now, 0.12);
    }
    if (this.padBus) {
      this.padBus.gain.setTargetAtTime(
        getEffectiveGain("pad", this.params.synthPadMix, this.params) * 0.24,
        now,
        0.1
      );
    }
    if (this.subBus) {
      this.subBus.gain.setTargetAtTime(
        getEffectiveGain("sub", this.params.subDroneGain, this.params) * 0.26,
        now,
        0.1
      );
    }
    if (this.windBus) {
      this.windBus.gain.setTargetAtTime(
        getEffectiveGain("wind", this.params.cosmicWindGain, this.params) * 0.18,
        now,
        0.1
      );
    }
    if (this.arpBus) {
      this.arpBus.gain.setTargetAtTime(
        getEffectiveGain("arp", this.params.arpeggioGain, this.params) * 0.28,
        now,
        0.1
      );
    }
    if (this.sonarBus) {
      this.sonarBus.gain.setTargetAtTime(
        getEffectiveGain("sonar", this.params.sonarPulseGain, this.params) * 0.3,
        now,
        0.1
      );
    }
    if (this.guitarBus) {
      this.guitarBus.gain.setTargetAtTime(
        getEffectiveGain("guitar", this.params.guitarGain, this.params) * 0.32,
        now,
        0.1
      );
    }
    if (this.acousticGuitarBus) {
      this.acousticGuitarBus.gain.setTargetAtTime(
        getEffectiveGain("acousticGuitar", this.params.acousticGuitarGain, this.params) *
          0.4,
        now,
        0.1
      );
    }
    if (this.pianoBus) {
      this.pianoBus.gain.setTargetAtTime(
        getEffectiveGain("piano", this.params.pianoGain, this.params) * 0.38,
        now,
        0.1
      );
    }
    if (this.violinBus) {
      this.violinBus.gain.setTargetAtTime(
        getEffectiveGain("violin", this.params.violinGain, this.params) * 0.34,
        now,
        0.1
      );
    }
    if (this.bassBus) {
      this.bassBus.gain.setTargetAtTime(
        getEffectiveGain("bass", this.params.bassGain, this.params) * 0.42,
        now,
        0.1
      );
    }
    if (this.fluteBus) {
      this.fluteBus.gain.setTargetAtTime(
        getEffectiveGain("flute", this.params.fluteGain, this.params) * 0.34,
        now,
        0.1
      );
    }
    if (this.drumsBus) {
      this.drumsBus.gain.setTargetAtTime(
        getEffectiveGain("drums", this.params.drumsGain, this.params) * 0.48,
        now,
        0.1
      );
    }
    if (this.masterGain && !skipMasterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.001, this.params.masterVolume * 0.65),
        now,
        0.1
      );
    }
  }

  public playUiChime(kind: "hover" | "confirm" | "launch" = "confirm"): void {
    try {
      // Never allocate AudioContext synchronously on hover before user gesture
      if (kind === "hover" && (!this.ctx || this.ctx.state !== "running")) {
        return;
      }
      const ctx = this.ensureContext();
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = "lowpass";
      filter.frequency.value = kind === "hover" ? 1400 : 2400;

      if (kind === "hover") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.08);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.04, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (kind === "confirm") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(659.25, now + 0.07);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } else {
        const freqs = [220, 329.63, 440, 659.25];
        freqs.forEach((f, idx) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = idx % 2 === 0 ? "triangle" : "sine";
          o.frequency.setValueAtTime(f, now + idx * 0.05);
          g.gain.setValueAtTime(0.001, now + idx * 0.05);
          g.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.05 + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.9);
          o.connect(filter).connect(g).connect(ctx.destination);
          o.start(now + idx * 0.05);
          o.stop(now + idx * 0.05 + 0.95);
        });
      }
    } catch {
      // Ignore autoplay restriction until user gesture
    }
  }

  private ensurePersistentGraph(ctx: AudioContext): void {
    if (this.graphBuilt || !this.masterGain) return;

    this.ensureCachedBuffers(ctx);
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();

    const convolver = ctx.createConvolver();
    convolver.buffer = createSpaceImpulseBuffer(ctx, 2.6, 2.5);

    const pingPong = createPingPongDelayChain(
      ctx,
      this.params.tempoBpm,
      this.dryGain,
      convolver
    );
    this.delayL = pingPong.delayL;
    this.delayR = pingPong.delayR;
    const delay = pingPong.input;

    this.dryGain.connect(this.masterGain);
    convolver.connect(this.wetGain);
    this.wetGain.connect(this.masterGain);

    // Pad bus + filter + persistent analog stereo chorus
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.frequency.value = this.params.filterCutoff;
    this.padFilter.Q.value =
      this.params.synthTimbre === "orbital-bass" ? 2.6 : 1.8;

    this.padBus = ctx.createGain();
    this.padBus.gain.value = this.params.synthPadMix * 0.24;
    const padChorus = createStereoChorusChain(ctx, this.padFilter);
    const padHpf = createBusHighpass(ctx, 120, padChorus.input);
    this.padBus.connect(padHpf);
    this.padFilter.connect(this.dryGain);
    this.padFilter.connect(convolver);

    // Sub-orbital drone bus
    this.subBus = ctx.createGain();
    this.subBus.gain.value = this.params.subDroneGain * 0.26;
    this.subFilter = ctx.createBiquadFilter();
    this.subFilter.type = "lowpass";
    this.subFilter.frequency.value = 220;
    this.subFilter.connect(this.subBus);
    this.subBus.connect(this.dryGain);
    this.subBus.connect(convolver);

    // Cosmic Solar Wind bus
    this.windBus = ctx.createGain();
    this.windBus.gain.value = this.params.cosmicWindGain * 0.18;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 460;
    this.windFilter.Q.value = 1.1;
    this.windPanner = ctx.createStereoPanner();
    this.windFilter.connect(this.windPanner).connect(this.windBus);
    this.windBus.connect(this.dryGain);
    this.windBus.connect(convolver);

    // Arpeggio + Sonar buses with low-cut clarity
    this.arpBus = ctx.createGain();
    this.arpBus.gain.value = this.params.arpeggioGain * 0.28;
    const arpHpf = createBusHighpass(ctx, 180, this.dryGain);
    this.arpBus.connect(arpHpf);
    this.arpBus.connect(delay);

    this.sonarBus = ctx.createGain();
    this.sonarBus.gain.value = this.params.sonarPulseGain * 0.3;
    this.sonarBus.connect(this.dryGain);
    this.sonarBus.connect(delay);
    this.sonarBus.connect(convolver);

    // Clean Electric Guitar bus
    this.guitarBus = ctx.createGain();
    this.guitarBus.gain.value = this.params.guitarGain * 0.32;
    const guitarHpf = createBusHighpass(ctx, 110, this.dryGain);
    this.guitarBus.connect(guitarHpf);
    this.guitarBus.connect(delay);
    this.guitarBus.connect(convolver);
    this.guitarAmpIn = createRockGuitarAmpChain(ctx, this.guitarBus);

    // Acoustic Guitar bus
    this.acousticGuitarBus = ctx.createGain();
    this.acousticGuitarBus.gain.value = this.params.acousticGuitarGain * 0.4;
    const acousticHpf = createBusHighpass(ctx, 120, this.dryGain);
    this.acousticGuitarBus.connect(acousticHpf);
    this.acousticGuitarBus.connect(convolver);

    // Piano bus
    this.pianoBus = ctx.createGain();
    this.pianoBus.gain.value = this.params.pianoGain * 0.38;
    const pianoHpf = createBusHighpass(ctx, 95, this.dryGain);
    this.pianoBus.connect(pianoHpf);
    this.pianoBus.connect(delay);
    this.pianoBus.connect(convolver);

    // Solo Bowed Violin bus
    this.violinBus = ctx.createGain();
    this.violinBus.gain.value = this.params.violinGain * 0.34;
    const violinHpf = createBusHighpass(ctx, 190, this.dryGain);
    this.violinBus.connect(violinHpf);
    this.violinBus.connect(convolver);

    // Clean Electric Bass bus
    this.bassBus = ctx.createGain();
    this.bassBus.gain.value = this.params.bassGain * 0.42;
    this.bassBus.connect(this.dryGain);

    // Breathy Flute / Lead bus
    this.fluteBus = ctx.createGain();
    this.fluteBus.gain.value = this.params.fluteGain * 0.34;
    const fluteHpf = createBusHighpass(ctx, 300, this.dryGain);
    this.fluteBus.connect(fluteHpf);
    this.fluteBus.connect(delay);
    this.fluteBus.connect(convolver);

    // Multi-Style Drum Kit bus (drumNoiseBuffer already initialized by ensureSharedConvolver)
    this.drumsBus = ctx.createGain();
    this.drumsBus.gain.value = this.params.drumsGain * 0.48;
    const drumRoomSend = ctx.createGain();
    drumRoomSend.gain.value = 0.2;
    this.drumsBus.connect(this.dryGain);
    this.drumsBus.connect(drumRoomSend).connect(convolver);

    this.graphBuilt = true;
  }

  private startContinuousSources(ctx: AudioContext): void {
    if (!this.padFilter || !this.subFilter || !this.windFilter || !this.windPanner) {
      return;
    }

    this.lfoOsc = ctx.createOscillator();
    this.lfoOsc.type = "sine";
    this.lfoOsc.frequency.value = 0.11;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 220;
    this.lfoOsc.connect(lfoDepth);
    lfoDepth.connect(this.padFilter.frequency);
    this.lfoOsc.start();

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const baseSub = prog.chords[0][0] / 2;
    const subFreqs = [baseSub, baseSub * 1.004, prog.chords[0][0]];
    this.subOscs = subFreqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? "triangle" : "sine";
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 2 ? 0.22 : 0.42;
      osc.connect(g).connect(this.subFilter!);
      osc.start();
      return osc;
    });

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = createCosmicNoiseBuffer(ctx, 6);
    noiseSrc.loop = true;

    this.windLfo = ctx.createOscillator();
    this.windLfo.type = "sine";
    this.windLfo.frequency.value = 0.06;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 260;
    this.windLfo.connect(windLfoDepth).connect(this.windFilter.frequency);
    this.windLfo.start();

    this.panLfo = ctx.createOscillator();
    this.panLfo.type = "sine";
    this.panLfo.frequency.value = 0.045;
    const panDepth = ctx.createGain();
    panDepth.gain.value = 0.65;
    this.panLfo.connect(panDepth).connect(this.windPanner.pan);
    this.panLfo.start();

    noiseSrc.connect(this.windFilter);
    noiseSrc.start();
    this.noiseSource = noiseSrc;

    this.currentChordIdx = 0;
    this.rebuildPadOscs(ctx);
  }

  private rebuildPadOscs(ctx: AudioContext): void {
    if (!this.padBus) return;
    this.padOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.padOscs = [];

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];
    const waveBank = getWaveBank(ctx);

    chord.forEach((freq, idx) => {
      const wave = getTimbreWaveforms(this.params.synthTimbre, idx);
      const voiceFreq =
        this.params.synthTimbre === "orbital-bass" && idx < 2 ? freq * 0.5 : freq;
      [-wave.detuneSpread, wave.detuneSpread].forEach((detuneCents, dIdx) => {
        const osc = ctx.createOscillator();
        const waveType = dIdx === 0 ? wave.primary : wave.secondary;
        if (waveType === "sawtooth") {
          osc.setPeriodicWave(waveBank.warmSaw);
        } else if (waveType === "square") {
          osc.setPeriodicWave(waveBank.warmOrgan);
        } else {
          osc.type = waveType;
        }
        osc.frequency.value =
          dIdx === 1 && this.params.synthTimbre === "space-organ"
            ? voiceFreq * wave.subMult
            : voiceFreq;
        osc.detune.value = detuneCents;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value =
          this.params.synthTimbre === "fm-bells" ? 0.09 : 0.12;
        osc.connect(voiceGain).connect(this.padBus!);
        osc.start();
        this.padOscs.push(osc);
      });
    });
  }

  private applyCurrentChord(scheduledTime?: number): void {
    if (!this.ctx || this.padOscs.length === 0) return;
    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];
    const now = scheduledTime ?? this.ctx.currentTime;
    const wave = getTimbreWaveforms(this.params.synthTimbre, 0);

    chord.forEach((freq, idx) => {
      const voiceFreq =
        this.params.synthTimbre === "orbital-bass" && idx < 2 ? freq * 0.5 : freq;
      const oscA = this.padOscs[idx * 2];
      const oscB = this.padOscs[idx * 2 + 1];
      if (oscA) oscA.frequency.setTargetAtTime(voiceFreq, now, 0.85);
      if (oscB) {
        oscB.frequency.setTargetAtTime(
          this.params.synthTimbre === "space-organ"
            ? voiceFreq * wave.subMult
            : voiceFreq,
          now,
          0.85
        );
      }
    });

    const rootSub = chord[0] / 2;
    if (this.subOscs[0]) this.subOscs[0].frequency.setTargetAtTime(rootSub, now, 0.9);
    if (this.subOscs[1])
      this.subOscs[1].frequency.setTargetAtTime(rootSub * 1.004, now, 0.9);
    if (this.subOscs[2])
      this.subOscs[2].frequency.setTargetAtTime(chord[0], now, 0.9);
  }

  private triggerArpNote(
    section: ArrangementSection,
    totalStep: number,
    now: number
  ): void {
    if (!this.ctx || !this.arpBus || !this.isPlaying) return;
    if (getEffectiveGain("arp", this.params.arpeggioGain, this.params) <= 0.01) {
      return;
    }
    const density = this.params.melodyDensity ?? "balanced";
    if (density === "minimal" && totalStep % 2 === 1) return;
    if (density === "balanced" && section === "bridge" && totalStep % 2 === 1) return;

    const seq = buildMelodySequence(
      this.params.progressionIndex,
      this.params.arpPatternMode,
      this.params.melodySeed
    );
    const note = seq[this.currentArpIdx % seq.length];
    const arpFreq =
      (section === "climax" || (density === "rich" && totalStep % 4 === 0)) &&
      totalStep % 2 === 0 &&
      note.freq * 2 <= 2100
        ? note.freq * 2
        : note.freq;
    const panVal = Math.sin(this.currentArpIdx * 0.85) * 0.52;
    this.currentArpIdx = (this.currentArpIdx + 1) % seq.length;

    const osc = this.ctx.createOscillator();
    const modOsc = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();
    const noteFilter = this.ctx.createBiquadFilter();
    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(panVal, now);

    const isBell = this.params.synthTimbre === "fm-bells";
    osc.type = isBell ? "sine" : "triangle";
    osc.frequency.setValueAtTime(arpFreq, now);

    modOsc.type = "sine";
    modOsc.frequency.setValueAtTime(arpFreq * (isBell ? 3.5 : 2), now);
    modGain.gain.setValueAtTime(isBell ? 180 : 35, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + 0.8);
    modOsc.connect(modGain).connect(osc.frequency);

    noteFilter.type = "lowpass";
    noteFilter.frequency.setValueAtTime(
      Math.min(5200, this.params.filterCutoff * (section === "climax" ? 2.6 : 2.3)),
      now
    );

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(isBell ? 0.28 : 0.22, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(noteFilter).connect(panner).connect(env).connect(this.arpBus);

    osc.start(now);
    modOsc.start(now);
    osc.stop(now + 1.5);
    modOsc.stop(now + 1.5);
  }

  private triggerSonarPulse(now: number): void {
    if (!this.ctx || !this.sonarBus || !this.isPlaying) return;
    if (getEffectiveGain("sonar", this.params.sonarPulseGain, this.params) <= 0.01) {
      return;
    }

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const pool = prog.scalePool;
    const note = pool[(this.sonarStepIdx * 3) % pool.length];
    const pan = (this.sonarStepIdx % 2 === 0 ? -1 : 1) * 0.65;
    this.sonarStepIdx++;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();

    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq * 1.5, now);
    osc.frequency.exponentialRampToValueAtTime(note.freq * 1.49, now + 2.4);

    panner.pan.setValueAtTime(pan, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.22, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

    osc.connect(panner).connect(env).connect(this.sonarBus);
    osc.start(now);
    osc.stop(now + 2.85);
  }

  private triggerGuitarStep(
    stepInBar: number,
    barIndex: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.guitarAmpIn || !this.isPlaying) return;
    if (getEffectiveGain("guitar", this.params.guitarGain, this.params) <= 0.01) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const step = stepInBar % 8;
    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];
    const rootFreq = chord[0];

    if (section === "bridge" && barIndex % 4 < 2) {
      if (step === 0 || step === 4) {
        scheduleRockGuitarHit(
          this.ctx,
          this.guitarAmpIn,
          rootFreq,
          now,
          "palm-mute",
          step === 0 ? -0.16 : 0.16
        );
      }
      return;
    }

    if (step === 0 || step === 4) {
      scheduleRockGuitarHit(
        this.ctx,
        this.guitarAmpIn,
        rootFreq,
        now,
        "power-chord",
        step === 0 ? -0.2 : 0.2
      );
    } else if ((step === 2 || (step === 5 && density !== "minimal"))) {
      scheduleRockGuitarHit(
        this.ctx,
        this.guitarAmpIn,
        rootFreq,
        now,
        "palm-mute",
        -0.12
      );
    } else if (
      (step === 6 && density !== "minimal") ||
      ((section === "climax" || density === "rich") && step === 7 && barIndex % 2 === 1)
    ) {
      const leadNote =
        prog.scalePool[(step + this.params.melodySeed + barIndex) % prog.scalePool.length];
      scheduleRockGuitarHit(
        this.ctx,
        this.guitarAmpIn,
        leadNote.freq,
        now,
        "lead",
        0.22
      );
    }
  }

  private triggerDrumStep(
    stepInBar: number,
    barIndex: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.drumsBus || !this.drumNoiseBuffer || !this.isPlaying)
      return;
    if (getEffectiveGain("drums", this.params.drumsGain, this.params) <= 0.01) {
      return;
    }
    const density = this.params.melodyDensity ?? "balanced";
    if (density === "minimal" && stepInBar % 2 === 1) {
      return;
    }

    scheduleDrumStepForStyle(
      this.ctx,
      this.drumsBus,
      this.drumNoiseBuffer,
      this.params.rhythmStyle,
      stepInBar,
      barIndex,
      now,
      section
    );
  }

  private triggerBassStep(
    stepInBar: number,
    barIndex: number,
    eighthSec: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.bassBus || !this.isPlaying) return;
    if (getEffectiveGain("bass", this.params.bassGain, this.params) <= 0.01) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const step = stepInBar % 8;
    if (section === "bridge" && barIndex % 4 < 2 && step !== 0) return;
    if (density === "minimal" && step !== 0 && step !== 4) return;
    if (step !== 0 && step !== 3 && step !== 4 && step !== 6) return;

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];
    const freq =
      step === 0 || step === 4
        ? chord[0]
        : step === 3
          ? chord[section === "B" || section === "climax" ? 2 : 1]
          : chord[0] * 2;
    const dur =
      section === "bridge" && barIndex % 4 < 2
        ? eighthSec * 3.4
        : step === 3 || step === 6
          ? eighthSec * 0.9
          : eighthSec * 1.85;
    scheduleBassNote(this.ctx, this.bassBus, freq, now, dur);
  }

  private triggerFluteStep(
    totalStep: number,
    eighthSec: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.fluteBus || !this.drumNoiseBuffer || !this.isPlaying)
      return;
    if (getEffectiveGain("flute", this.params.fluteGain, this.params) <= 0.01) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const barIndex = Math.floor(totalStep / 8);
    const violinAudible =
      getEffectiveGain("violin", this.params.violinGain, this.params) > 0.01;
    // Call-and-response in A/B, lush duo harmony in Climax or Rich density, airy Flute solo in Bridge
    if (
      density !== "rich" &&
      violinAudible &&
      (section === "A" || section === "B") &&
      barIndex % 2 === 0
    ) {
      return;
    }

    const step = totalStep % 8;
    if (density === "minimal" && step !== 2) return;
    if (step !== 2 && step !== 6) return;

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const pool = prog.scalePool;
    const phraseIdx = Math.floor(totalStep / 4);
    const offset = section === "climax" ? 2 : section === "B" ? 1 : 0;
    const note =
      pool[(phraseIdx * 3 + 1 + offset + this.params.melodySeed) % pool.length];
    const durationSec = eighthSec * (section === "bridge" ? 3.0 : 2.4);

    scheduleFluteNote(
      this.ctx,
      this.fluteBus,
      this.drumNoiseBuffer,
      note.freq,
      now,
      durationSec,
      0.24
    );
  }

  private triggerAcousticGuitarStep(
    stepInBar: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.acousticGuitarBus || !this.isPlaying) return;
    if (
      getEffectiveGain(
        "acousticGuitar",
        this.params.acousticGuitarGain,
        this.params
      ) <= 0.01
    ) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const fingerPickMap: Record<number, number> = {
      1: 1,
      3: 2,
      4: 4,
      7: 3,
    };
    const step = stepInBar % 8;
    if (density === "minimal" && step === 7) return;
    const chordNoteIdx =
      (section === "climax" || density === "rich") && step === 6
        ? 0
        : fingerPickMap[step];
    if (chordNoteIdx === undefined) return;

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];
    const mult = step === 6 ? 4 : 2;
    const freq = chord[chordNoteIdx % chord.length] * mult;

    scheduleAcousticGuitarPluck(
      this.ctx,
      this.acousticGuitarBus,
      freq,
      now,
      step === 6 ? -0.25 : 0.22
    );
  }

  private triggerPianoStep(
    stepInBar: number,
    barIndex: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.pianoBus || !this.isPlaying) return;
    if (getEffectiveGain("piano", this.params.pianoGain, this.params) <= 0.01) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const step = stepInBar % 8;
    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const chord = prog.chords[this.currentChordIdx % prog.chords.length];

    if (step === 0) {
      const notes =
        section === "climax" || section === "B" || density === "rich"
          ? [chord[0] * 2, chord[2] * 2, chord[3] * 2, chord[4] * 2]
          : [chord[0] * 2, chord[2] * 2, chord[3] * 2];
      notes.forEach((f, idx) => {
        schedulePianoNote(
          this.ctx!,
          this.pianoBus!,
          f,
          now + idx * 0.025,
          -0.2 + idx * 0.14
        );
      });
    } else if (step === 4) {
      if (section === "bridge" && barIndex % 4 < 2) return;
      schedulePianoNote(
        this.ctx,
        this.pianoBus,
        chord[section === "B" ? 3 : 4] * 2,
        now,
        0.15
      );
    } else if (density === "rich" && step === 6) {
      schedulePianoNote(this.ctx, this.pianoBus, chord[2] * 4, now, -0.18);
    }
  }

  private triggerViolinStep(
    totalStep: number,
    eighthSec: number,
    section: ArrangementSection,
    now: number
  ): void {
    if (!this.ctx || !this.violinBus || !this.isPlaying) return;
    if (getEffectiveGain("violin", this.params.violinGain, this.params) <= 0.01) {
      return;
    }

    const density = this.params.melodyDensity ?? "balanced";
    const barIndex = Math.floor(totalStep / 8);
    const fluteAudible =
      getEffectiveGain("flute", this.params.fluteGain, this.params) > 0.01;
    if (
      density !== "rich" &&
      fluteAudible &&
      (section === "A" || section === "B") &&
      barIndex % 2 === 1
    ) {
      return;
    }
    if (fluteAudible && section === "bridge" && barIndex % 4 < 2) {
      return;
    }

    const step = totalStep % 8;
    if (density === "minimal" && step !== 0) return;
    if (step !== 0 && step !== 4) return;

    const prog =
      CHORD_PROGRESSIONS[
        this.params.progressionIndex % CHORD_PROGRESSIONS.length
      ];
    const pool = prog.scalePool;
    const phraseIdx = Math.floor(totalStep / 4);
    const note = pool[(phraseIdx * 2 + this.params.melodySeed) % pool.length];
    const freq =
      (section === "climax" || density === "rich") && note.freq * 1.5 <= 1180
        ? note.freq * 1.5
        : note.freq;
    const durationSec = eighthSec * 3.8;

    scheduleViolinNote(this.ctx, this.violinBus, freq, now, durationSec, -0.2);
  }

  private scheduleLoop(resetPosition = true): void {
    this.clearTimers();
    if (!this.ctx) return;

    if (resetPosition) {
      this.currentStepInBar = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.025;
    } else if (this.nextNoteTime < this.ctx.currentTime) {
      this.nextNoteTime = this.ctx.currentTime + 0.025;
    }

    const safeBpm = Number.isFinite(this.params.tempoBpm)
      ? Math.max(40, this.params.tempoBpm)
      : 72;
    const eighthSec = 60 / safeBpm / 2;
    const lookaheadSec = 0.12;

    const advanceAndSchedule = () => {
      if (!this.ctx || !this.isPlaying) return;
      const prog =
        CHORD_PROGRESSIONS[
          Math.abs(Math.floor(this.params.progressionIndex || 0)) %
            CHORD_PROGRESSIONS.length
        ];

      let guard = 0;
      while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec && guard < 16) {
        guard++;
        const scheduledTime = this.nextNoteTime;
        const totalStep = this.currentStepInBar;
        const step = totalStep % 8;
        const barIndex = Math.floor(totalStep / 8);
        const section = getArrangementSection(
          barIndex,
          this.params.arrangementStructure ?? "crescendo"
        );

        try {
          if (totalStep > 0 && totalStep % 16 === 0) {
            this.currentChordIdx =
              (this.currentChordIdx + 1) % prog.chords.length;
            this.applyCurrentChord(scheduledTime);
          }

          if (totalStep % 12 === 4) {
            this.triggerSonarPulse(scheduledTime);
          }

          this.triggerArpNote(section, totalStep, scheduledTime);
          this.triggerGuitarStep(step, barIndex, section, scheduledTime);
          this.triggerBassStep(step, barIndex, eighthSec, section, scheduledTime);
          this.triggerAcousticGuitarStep(step, section, scheduledTime);
          this.triggerPianoStep(step, barIndex, section, scheduledTime);
          this.triggerViolinStep(totalStep, eighthSec, section, scheduledTime);
          this.triggerFluteStep(totalStep, eighthSec, section, scheduledTime);
          this.triggerDrumStep(step, barIndex, section, scheduledTime);
        } catch {
          // keep scheduler alive even if a single step fails
        }

        this.currentStepInBar++;
        this.nextNoteTime += eighthSec;
      }
      if (this.nextNoteTime < this.ctx.currentTime - 0.5) {
        this.nextNoteTime = this.ctx.currentTime + 0.025;
      }
    };

    advanceAndSchedule();
    this.schedulerTimer = window.setInterval(advanceAndSchedule, 25);
  }

  private clearTimers(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private stopContinuousSources(): void {
    this.clearTimers();
    this.padOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    this.subOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    [this.lfoOsc, this.windLfo, this.panLfo, this.noiseSource].forEach(
      (node) => {
        if (!node) return;
        try {
          node.stop();
          node.disconnect();
        } catch {
          // ignore
        }
      }
    );
    this.padOscs = [];
    this.subOscs = [];
    this.lfoOsc = null;
    this.windLfo = null;
    this.panLfo = null;
    this.noiseSource = null;
  }
}

export const solarisSynth = new SolarisSynthEngine();

function foldSeamlessLoopBuffer(
  ctx: BaseAudioContext,
  source: AudioBuffer,
  loopFrames: number
): AudioBuffer {
  const sampleRate = source.sampleRate;
  const numChannels = source.numberOfChannels;
  const result = ctx.createBuffer(numChannels, loopFrames, sampleRate);

  const tailFrames = Math.min(source.length - loopFrames, loopFrames);
  const crossfadeFrames = Math.min(Math.floor(sampleRate * 0.03), loopFrames);

  for (let ch = 0; ch < numChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = result.getChannelData(ch);

    dst.set(src.subarray(0, loopFrames));

    // Wrap reverb/delay tail back into the opening seconds so loop repeats seamlessly
    for (let i = 0; i < tailFrames; i++) {
      const tailWeight = 1 - i / tailFrames;
      const wrapped = dst[i] + src[loopFrames + i] * tailWeight;
      dst[i] = wrapped > 0.98 ? 0.98 : wrapped < -0.98 ? -0.98 : wrapped;
    }

    // Tiny micro-crossfade right at the wrap boundary to guarantee zero click
    for (let i = 0; i < crossfadeFrames; i++) {
      const t = i / crossfadeFrames;
      const endSample = dst[loopFrames - crossfadeFrames + i];
      dst[i] = dst[i] * t + endSample * (1 - t) * 0.15 + dst[i] * (1 - t) * 0.85;
    }
  }

  return result;
}

function normalizeRenderedAudioBuffer(buffer: AudioBuffer): AudioBuffer {
  const channels = buffer.numberOfChannels;
  const len = buffer.length;
  let peak = 0;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const abs = data[i] < 0 ? -data[i] : data[i];
      if (abs > peak) peak = abs;
    }
  }

  const targetPeak = 0.92;
  if (peak <= 0.001) return buffer;
  const gain = peak > targetPeak ? targetPeak / peak : Math.min(2.2, targetPeak / peak);
  if (Math.abs(gain - 1) < 0.02 && peak <= 0.96) return buffer;

  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const s = data[i] * gain;
      data[i] = s > 0.985 || s < -0.985 ? Math.tanh(s) : s;
    }
  }
  return buffer;
}

export interface RenderedTrackBufferResult {
  audioBuffer: AudioBuffer;
  exportMode: ExportMode;
  exportFormat: AudioExportFormat;
  actualDurationSeconds: number;
}

let preferPureJsRenderer = false;
let offlineAudioProbePromise: Promise<boolean> | null = null;

async function canUseOfflineAudioContextFast(): Promise<boolean> {
  if (preferPureJsRenderer || typeof OfflineAudioContext === "undefined") {
    return false;
  }
  if (!offlineAudioProbePromise) {
    offlineAudioProbePromise = (async () => {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      try {
        const probeCtx = new OfflineAudioContext(1, 128, 44100);
        const osc = probeCtx.createOscillator();
        const gain = probeCtx.createGain();
        gain.gain.value = 0;
        osc.connect(gain).connect(probeCtx.destination);
        osc.start(0);
        osc.stop(0.002);
        await Promise.race([
          probeCtx.startRendering(),
          new Promise<never>((_, reject) => {
            timerId = setTimeout(
              () => reject(new Error("PROBE_TIMEOUT")),
              350
            );
          }),
        ]);
        return true;
      } catch {
        preferPureJsRenderer = true;
        return false;
      } finally {
        if (timerId !== undefined) clearTimeout(timerId);
      }
    })();
  }
  return offlineAudioProbePromise;
}

function renderTrackWithPureJs(
  params: SynthParams,
  safeDurationTarget: number,
  exportMode: ExportMode,
  exportFormat: AudioExportFormat
): RenderedTrackBufferResult {
  const pcm = renderPureJsPcmMix(
    params,
    safeDurationTarget,
    exportMode,
    exportFormat,
    (id: PureJsDrumHitId, sampleRate: number) =>
      getOrSynthesizeDrumHitPcm(id as DrumHitId, sampleRate)
  );
  const audioBuffer = createAudioBufferFromStereoPcm(
    pcm.sampleRate,
    pcm.left,
    pcm.right,
    solarisSynth.getExistingContext()
  );
  return {
    audioBuffer,
    exportMode: pcm.exportMode,
    exportFormat: pcm.exportFormat,
    actualDurationSeconds: pcm.actualDurationSeconds,
  };
}

export async function renderSynthTrackBuffer(
  rawParams: SynthParams,
  targetDurationSeconds = 30,
  rawExportMode: ExportMode = "seamless-loop",
  rawExportFormat: AudioExportFormat = "flac"
): Promise<RenderedTrackBufferResult> {
  const params = sanitizeEngineParams(rawParams);
  const safeDurationTarget = finiteNum(targetDurationSeconds, 30, 4, 180);
  const exportMode: ExportMode =
    rawExportMode === "cinematic" ? "cinematic" : "seamless-loop";
  const exportFormat: AudioExportFormat =
    rawExportFormat === "mp3" ||
    rawExportFormat === "opus-webm" ||
    rawExportFormat === "wav" ||
    rawExportFormat === "flac"
      ? rawExportFormat
      : "flac";
  const density: MelodyDensity = params.melodyDensity ?? "balanced";

  const canUseOffline = await canUseOfflineAudioContextFast();
  if (!canUseOffline) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    return renderTrackWithPureJs(
      params,
      safeDurationTarget,
      exportMode,
      exportFormat
    );
  }

  // Render directly at 48kHz for Opus so we skip a second OfflineAudioContext resample pass
  const sampleRate = exportFormat === "opus-webm" ? 48000 : 44100;
  const beatSec = 60 / Math.max(40, params.tempoBpm);
  const chordBarSec = beatSec * 8;
  const fullCycleSec = chordBarSec * 4;

  // In seamless-loop mode, align loop length to full chord-bar multiples closest to target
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

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const masterCompressor = offline.createDynamicsCompressor();
  masterCompressor.threshold.value = -16;
  masterCompressor.knee.value = 14;
  masterCompressor.ratio.value = 2.8;
  masterCompressor.attack.value = 0.008;
  masterCompressor.release.value = 0.2;

  const structure: ArrangementStructure =
    params.arrangementStructure ?? "crescendo";
  const masterGain = offline.createGain();
  const targetMaster = Math.max(0.18, params.masterVolume * 0.65);

  if (exportMode === "cinematic") {
    const tFadeIn = Math.min(1.6, alignedDuration * 0.2);
    if (structure === "steady") {
      const tFadeOutStart = Math.max(tFadeIn + 0.1, alignedDuration - 1.4);
      masterGain.gain.setValueAtTime(0.0001, 0);
      masterGain.gain.exponentialRampToValueAtTime(
        targetMaster,
        Math.min(0.25, tFadeIn)
      );
      masterGain.gain.setValueAtTime(targetMaster, tFadeOutStart);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, alignedDuration);
    } else if (structure === "epic-finale") {
      const tAttack = Math.min(1.8, alignedDuration * 0.22);
      const tClimax = Math.max(tAttack + 0.1, alignedDuration * 0.72);
      const tRelease = Math.max(
        tClimax + 0.05,
        alignedDuration - Math.min(3.5, alignedDuration * 0.2)
      );
      masterGain.gain.setValueAtTime(0.0001, 0);
      masterGain.gain.exponentialRampToValueAtTime(targetMaster * 0.72, tAttack);
      masterGain.gain.linearRampToValueAtTime(
        Math.min(0.92, targetMaster * 1.15),
        tClimax
      );
      masterGain.gain.linearRampToValueAtTime(targetMaster * 0.94, tRelease);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, alignedDuration);
    } else {
      const tAttack = Math.min(1.6, alignedDuration * 0.2);
      const tPeak = Math.max(tAttack + 0.1, alignedDuration * 0.62);
      const tRelease = Math.max(
        tPeak + 0.05,
        alignedDuration - Math.min(2.6, alignedDuration * 0.2)
      );
      masterGain.gain.setValueAtTime(0.0001, 0);
      masterGain.gain.exponentialRampToValueAtTime(targetMaster * 0.85, tAttack);
      masterGain.gain.linearRampToValueAtTime(
        Math.min(0.88, targetMaster * 1.1),
        tPeak
      );
      masterGain.gain.linearRampToValueAtTime(targetMaster * 0.9, tRelease);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, alignedDuration);
    }
  } else {
    masterGain.gain.setValueAtTime(targetMaster, 0);
  }

  configureStudioFinishChain(
    offline,
    params.studioFinish,
    masterGain,
    masterCompressor
  );
  masterCompressor.connect(offline.destination);

  const effPad = getEffectiveGain("pad", params.synthPadMix, params);
  const effSub = getEffectiveGain("sub", params.subDroneGain, params);
  const effWind = getEffectiveGain("wind", params.cosmicWindGain, params);
  const effArp = getEffectiveGain("arp", params.arpeggioGain, params);
  const effSonar = getEffectiveGain("sonar", params.sonarPulseGain, params);
  const effGuitar = getEffectiveGain("guitar", params.guitarGain, params);
  const effAcoustic = getEffectiveGain(
    "acousticGuitar",
    params.acousticGuitarGain,
    params
  );
  const effPiano = getEffectiveGain("piano", params.pianoGain, params);
  const effViolin = getEffectiveGain("violin", params.violinGain, params);
  const effBass = getEffectiveGain("bass", params.bassGain, params);
  const effFlute = getEffectiveGain("flute", params.fluteGain, params);
  const effDrums = getEffectiveGain("drums", params.drumsGain, params);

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

  const spaceMult =
    params.studioFinish === "deep-space"
      ? 1.2
      : params.studioFinish === "retro-lofi"
        ? 0.85
        : 1.0;

  const dryGain = offline.createGain();
  dryGain.gain.value = 1 - params.reverbMix * 0.42;
  dryGain.connect(masterGain);

  let reverbSend: GainNode | null = null;
  if (hasReverb) {
    const wetGain = offline.createGain();
    wetGain.gain.value = params.reverbMix * 0.88 * spaceMult;
    wetGain.connect(masterGain);
    reverbSend = createFastOfflineReverb(offline, params.studioFinish, wetGain);
  }

  let delay: GainNode | null = null;
  if (needsDelay) {
    delay = createPingPongDelayChain(
      offline,
      params.tempoBpm,
      dryGain,
      reverbSend
    ).input;
  }

  const prog =
    CHORD_PROGRESSIONS[params.progressionIndex % CHORD_PROGRESSIONS.length];

  // Pad bus + filter + static stereo spread + dynamic climax curve
  const padOscPairs: Array<[OscillatorNode, OscillatorNode]> = [];
  if (hasPad) {
    const padFilter = offline.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.Q.value = params.synthTimbre === "orbital-bass" ? 3.2 : 2.1;

    if (exportMode === "cinematic") {
      if (structure === "steady") {
        padFilter.frequency.setValueAtTime(
          Math.min(4800, params.filterCutoff * 1.12),
          0
        );
      } else if (structure === "epic-finale") {
        padFilter.frequency.setValueAtTime(params.filterCutoff * 0.5, 0);
        padFilter.frequency.linearRampToValueAtTime(
          Math.min(5200, params.filterCutoff * 1.55),
          alignedDuration * 0.78
        );
        padFilter.frequency.linearRampToValueAtTime(
          params.filterCutoff * 0.68,
          alignedDuration
        );
      } else {
        padFilter.frequency.setValueAtTime(params.filterCutoff * 0.6, 0);
        padFilter.frequency.linearRampToValueAtTime(
          Math.min(4800, params.filterCutoff * 1.35),
          alignedDuration * 0.62
        );
        padFilter.frequency.linearRampToValueAtTime(
          params.filterCutoff * 0.72,
          alignedDuration
        );
      }
    } else {
      padFilter.frequency.setValueAtTime(params.filterCutoff, 0);
    }

    const lfoOsc = offline.createOscillator();
    lfoOsc.type = "sine";
    lfoOsc.frequency.value =
      exportMode === "seamless-loop" ? 2 / alignedDuration : 0.11;
    const lfoDepth = offline.createGain();
    lfoDepth.gain.value = 220;
    lfoOsc.connect(lfoDepth);
    lfoDepth.connect(padFilter.frequency);
    lfoOsc.start(0);
    lfoOsc.stop(alignedDuration);

    const padBus = offline.createGain();
    padBus.gain.setValueAtTime(effPad * 0.24, 0);
    if (exportMode === "seamless-loop") {
      padBus.gain.setValueAtTime(effPad * 0.24, alignedDuration - 0.08);
      padBus.gain.linearRampToValueAtTime(0.0001, alignedDuration);
    }
    const padSpreadIn = createStaticStereoSpreadChain(offline, padFilter);
    const padHpf = createBusHighpass(offline, 120, padSpreadIn);
    padBus.connect(padHpf);
    padFilter.connect(dryGain);
    if (reverbSend) padFilter.connect(reverbSend);

    const waveBank = getWaveBank(offline);
    prog.chords[0].forEach((freq, idx) => {
      const wave = getTimbreWaveforms(params.synthTimbre, idx);
      const voiceFreq =
        params.synthTimbre === "orbital-bass" && idx < 2 ? freq * 0.5 : freq;
      const oscA = offline.createOscillator();
      const oscB = offline.createOscillator();
      [oscA, oscB].forEach((osc, dIdx) => {
        const waveType = dIdx === 0 ? wave.primary : wave.secondary;
        if (waveType === "sawtooth") {
          osc.setPeriodicWave(waveBank.warmSaw);
        } else if (waveType === "square") {
          osc.setPeriodicWave(waveBank.warmOrgan);
        } else {
          osc.type = waveType;
        }
        osc.frequency.setValueAtTime(
          dIdx === 1 && params.synthTimbre === "space-organ"
            ? voiceFreq * wave.subMult
            : voiceFreq,
          0
        );
        osc.detune.value = dIdx === 0 ? -wave.detuneSpread : wave.detuneSpread;
        const voiceGain = offline.createGain();
        voiceGain.gain.value = params.synthTimbre === "fm-bells" ? 0.09 : 0.12;
        osc.connect(voiceGain).connect(padBus);
        osc.start(0);
        osc.stop(alignedDuration);
      });
      padOscPairs.push([oscA, oscB]);
    });
  }

  // Sub-orbital drone (only built when enabled)
  let subOscs: OscillatorNode[] = [];
  if (hasSub) {
    const subBus = offline.createGain();
    subBus.gain.setValueAtTime(effSub * 0.26, 0);
    if (exportMode === "seamless-loop") {
      subBus.gain.setValueAtTime(effSub * 0.26, alignedDuration - 0.08);
      subBus.gain.linearRampToValueAtTime(0.0001, alignedDuration);
    }
    const subFilter = offline.createBiquadFilter();
    subFilter.type = "lowpass";
    subFilter.frequency.value = 240;

    subOscs = [prog.chords[0][0] / 2, (prog.chords[0][0] / 2) * 1.004, prog.chords[0][0]].map(
      (f, idx) => {
        const osc = offline.createOscillator();
        osc.type = idx === 2 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, 0);
        const g = offline.createGain();
        g.gain.value = idx === 2 ? 0.22 : 0.42;
        osc.connect(g).connect(subFilter);
        osc.start(0);
        osc.stop(alignedDuration);
        return osc;
      }
    );
    subFilter.connect(subBus);
    subBus.connect(dryGain);
    if (reverbSend) subBus.connect(reverbSend);
  }

  // Schedule chord changes only when Pad or Sub oscillators exist
  if (hasPad || hasSub) {
    let chordIdx = 0;
    const wave = getTimbreWaveforms(params.synthTimbre, 0);
    for (let t = 0; t < alignedDuration - 0.1; t += chordBarSec) {
      const chord = prog.chords[chordIdx % prog.chords.length];
      if (hasPad) {
        chord.forEach((freq, idx) => {
          const voiceFreq =
            params.synthTimbre === "orbital-bass" && idx < 2 ? freq * 0.5 : freq;
          const pair = padOscPairs[idx];
          if (pair) {
            pair[0].frequency.setTargetAtTime(voiceFreq, t, 0.85);
            pair[1].frequency.setTargetAtTime(
              params.synthTimbre === "space-organ"
                ? voiceFreq * wave.subMult
                : voiceFreq,
              t,
              0.85
            );
          }
        });
      }
      if (hasSub) {
        const rootSub = chord[0] / 2;
        subOscs[0].frequency.setTargetAtTime(rootSub, t, 0.9);
        subOscs[1].frequency.setTargetAtTime(rootSub * 1.004, t, 0.9);
        subOscs[2].frequency.setTargetAtTime(chord[0], t, 0.9);
      }
      chordIdx++;
    }
  }

  // Cosmic wind with LFO sweep and stereo pan (only built when enabled)
  if (hasWind) {
    const windBus = offline.createGain();
    windBus.gain.setValueAtTime(effWind * 0.18, 0);
    if (exportMode === "seamless-loop") {
      windBus.gain.setValueAtTime(effWind * 0.18, alignedDuration - 0.1);
      windBus.gain.linearRampToValueAtTime(0.0001, alignedDuration);
    }

    const noiseSrc = offline.createBufferSource();
    noiseSrc.buffer = createCosmicNoiseBuffer(offline, 6);
    noiseSrc.loop = true;

    const windFilter = offline.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 460;
    windFilter.Q.value = 1.1;

    const windLfo = offline.createOscillator();
    windLfo.type = "sine";
    windLfo.frequency.value = 0.06;
    const windLfoDepth = offline.createGain();
    windLfoDepth.gain.value = 260;
    windLfo.connect(windLfoDepth).connect(windFilter.frequency);
    windLfo.start(0);
    windLfo.stop(alignedDuration);

    const windPanner = offline.createStereoPanner();
    const panLfo = offline.createOscillator();
    panLfo.type = "sine";
    panLfo.frequency.value = 0.045;
    const panDepth = offline.createGain();
    panDepth.gain.value = 0.65;
    panLfo.connect(panDepth).connect(windPanner.pan);
    panLfo.start(0);
    panLfo.stop(alignedDuration);

    noiseSrc.connect(windFilter).connect(windPanner).connect(windBus);
    noiseSrc.start(0);
    noiseSrc.stop(alignedDuration);
    windBus.connect(dryGain);
    if (reverbSend) windBus.connect(reverbSend);
  }

  // Schedule arpeggio motif, guitars, strings, keys, bass, flute, and drum kit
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
    const arpBus = offline.createGain();
    arpBus.gain.value = effArp * 0.28;
    const arpFilter = offline.createBiquadFilter();
    arpFilter.type = "lowpass";
    arpFilter.frequency.value = Math.min(5200, params.filterCutoff * 2.4);
    arpFilter.Q.value = 0.7;
    const arpHpf = createBusHighpass(offline, 180, dryGain);
    arpBus.connect(arpFilter);
    arpFilter.connect(arpHpf);
    if (delay) arpFilter.connect(delay);
    const arpPanRouter = createPanRouter(offline, arpBus);

    const seq = buildMelodySequence(
      params.progressionIndex,
      params.arpPatternMode,
      params.melodySeed
    );
    let arpIdx = 0;
    let arpStep = 0;
    const isBell = params.synthTimbre === "fm-bells";

    for (let t = 0.15; t < stopGridAt; t += eighthSec) {
      const section = getArrangementSection(Math.floor(arpStep / 8), structure);
      const curStep = arpStep;
      arpStep++;
      if (density === "minimal" && curStep % 2 === 1) continue;
      if (density === "balanced" && section === "bridge" && curStep % 2 === 1) continue;

      const note = seq[arpIdx % seq.length];
      const arpFreq =
        (section === "climax" || (density === "rich" && curStep % 4 === 0)) &&
        curStep % 2 === 0 &&
        note.freq * 2 <= 2100
          ? note.freq * 2
          : note.freq;
      const panVal = Math.sin(arpIdx * 0.85) * 0.52;
      arpIdx++;

      const osc = offline.createOscillator();
      const modOsc = offline.createOscillator();
      const modGain = offline.createGain();
      const env = offline.createGain();

      osc.type = isBell ? "sine" : "triangle";
      osc.frequency.setValueAtTime(arpFreq, t);

      modOsc.type = "sine";
      modOsc.frequency.setValueAtTime(arpFreq * (isBell ? 3.5 : 2), t);
      modGain.gain.setValueAtTime(isBell ? 180 : 35, t);
      modGain.gain.exponentialRampToValueAtTime(1, t + 0.8);
      modOsc.connect(modGain).connect(osc.frequency);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(isBell ? 0.28 : 0.22, t + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);

      osc.connect(env).connect(arpPanRouter(panVal));
      osc.start(t);
      modOsc.start(t);
      osc.stop(t + 1.5);
      modOsc.stop(t + 1.5);
    }
  }

  const hasGridInstruments =
    hasGuitar || hasAcoustic || hasPiano || hasBass || hasViolin || hasFlute || hasDrums;

  if (hasGridInstruments) {
    let guitarAmpIn: AudioNode | null = null;
    let guitarPanRouter: ((pan: number) => AudioNode) | undefined;
    if (hasGuitar) {
      const guitarBus = offline.createGain();
      guitarBus.gain.value = effGuitar * 0.32;
      const guitarHpf = createBusHighpass(offline, 110, dryGain);
      guitarBus.connect(guitarHpf);
      if (delay) guitarBus.connect(delay);
      if (reverbSend) guitarBus.connect(reverbSend);
      guitarAmpIn = createRockGuitarAmpChain(offline, guitarBus);
      guitarPanRouter = createPanRouter(offline, guitarAmpIn);
    }

    let acousticGuitarBus: AudioNode | null = null;
    let acousticPanRouter: ((pan: number) => AudioNode) | undefined;
    if (hasAcoustic) {
      const bus = offline.createGain();
      bus.gain.value = effAcoustic * 0.4;
      const acousticHpf = createBusHighpass(offline, 120, dryGain);
      bus.connect(acousticHpf);
      if (reverbSend) bus.connect(reverbSend);

      const woodResonance = offline.createBiquadFilter();
      woodResonance.type = "peaking";
      woodResonance.frequency.value = 215;
      woodResonance.Q.value = 1.2;
      woodResonance.gain.value = 2.4;
      woodResonance.connect(bus);
      acousticGuitarBus = woodResonance;
      acousticPanRouter = createPanRouter(offline, acousticGuitarBus);
    }

    let pianoBus: AudioNode | null = null;
    let pianoPanRouter: ((pan: number) => AudioNode) | undefined;
    if (hasPiano) {
      const bus = offline.createGain();
      bus.gain.value = effPiano * 0.38;
      const pianoHpf = createBusHighpass(offline, 95, dryGain);
      bus.connect(pianoHpf);
      if (delay) bus.connect(delay);
      if (reverbSend) bus.connect(reverbSend);

      const pianoWarmLp = offline.createBiquadFilter();
      pianoWarmLp.type = "lowpass";
      pianoWarmLp.frequency.value = 3400;
      pianoWarmLp.Q.value = 0.72;
      pianoWarmLp.connect(bus);
      pianoBus = pianoWarmLp;
      pianoPanRouter = createPanRouter(offline, pianoBus);
    }

    let violinBus: AudioNode | null = null;
    let violinPanRouter: ((pan: number) => AudioNode) | undefined;
    let sharedViolinVibratoLfo: OscillatorNode | undefined;
    if (hasViolin) {
      const bus = offline.createGain();
      bus.gain.value = effViolin * 0.34;
      const violinHpf = createBusHighpass(offline, 190, dryGain);
      bus.connect(violinHpf);
      if (reverbSend) bus.connect(reverbSend);

      const formantFilter = offline.createBiquadFilter();
      formantFilter.type = "peaking";
      formantFilter.frequency.value = 1750;
      formantFilter.Q.value = 1.2;
      formantFilter.gain.value = 2.2;

      const bodyLowpass = offline.createBiquadFilter();
      bodyLowpass.type = "lowpass";
      bodyLowpass.frequency.value = 2250;
      bodyLowpass.Q.value = 0.72;

      formantFilter.connect(bodyLowpass).connect(bus);
      violinBus = formantFilter;
      violinPanRouter = createPanRouter(offline, violinBus);

      sharedViolinVibratoLfo = offline.createOscillator();
      sharedViolinVibratoLfo.type = "sine";
      sharedViolinVibratoLfo.frequency.value = 5.2;
      sharedViolinVibratoLfo.start(0);
      sharedViolinVibratoLfo.stop(alignedDuration + 0.1);
    }

    let bassBus: GainNode | null = null;
    if (hasBass) {
      bassBus = offline.createGain();
      bassBus.gain.value = effBass * 0.42;
      bassBus.connect(dryGain);
    }

    let fluteBus: AudioNode | null = null;
    let flutePanRouter: ((pan: number) => AudioNode) | undefined;
    let sharedFluteVibratoLfo: OscillatorNode | undefined;
    if (hasFlute) {
      const bus = offline.createGain();
      bus.gain.value = effFlute * 0.34;
      const fluteHpf = createBusHighpass(offline, 300, dryGain);
      bus.connect(fluteHpf);
      if (delay) bus.connect(delay);
      if (reverbSend) bus.connect(reverbSend);

      const fluteFilter = offline.createBiquadFilter();
      fluteFilter.type = "lowpass";
      fluteFilter.frequency.value = 3200;
      fluteFilter.connect(bus);
      fluteBus = fluteFilter;
      flutePanRouter = createPanRouter(offline, fluteBus);

      sharedFluteVibratoLfo = offline.createOscillator();
      sharedFluteVibratoLfo.type = "sine";
      sharedFluteVibratoLfo.frequency.value = 5.1;
      sharedFluteVibratoLfo.start(0);
      sharedFluteVibratoLfo.stop(alignedDuration + 0.1);
    }

    const drumNoiseBuffer = hasFlute ? createDrumNoiseBuffer(offline) : null;

    let drumsBus: GainNode | null = null;
    if (hasDrums) {
      getPreRenderedDrumKit(offline);
      drumsBus = offline.createGain();
      drumsBus.gain.value = effDrums * 0.48;
      drumsBus.connect(dryGain);
      if (reverbSend) {
        const drumRoomSend = offline.createGain();
        drumRoomSend.gain.value = 0.2;
        drumsBus.connect(drumRoomSend).connect(reverbSend);
      }
    }

    const acousticOffsets: Record<number, number> = {
      1: 1,
      3: 2,
      4: 4,
      7: 3,
    };
    let gridStep = 0;
    for (let t = 0.05; t < stopGridAt; t += eighthSec) {
      const stepInBar = gridStep % 8;
      const barIndex = Math.floor(gridStep / 8);
      const section = getArrangementSection(barIndex, structure);
      const activeChordIdx = Math.floor(t / chordBarSec) % prog.chords.length;
      const activeChord = prog.chords[activeChordIdx];
      const useStagedEntry = exportMode === "cinematic" && structure !== "steady";

      if (guitarAmpIn) {
        const guitarStartSec = useStagedEntry ? chordBarSec * 0.5 : 0;
        if (t >= guitarStartSec) {
          const rootFreq = activeChord[0];
          if (section === "bridge" && barIndex % 4 < 2) {
            if (stepInBar === 0 || stepInBar === 4) {
              scheduleRockGuitarHit(
                offline,
                guitarAmpIn,
                rootFreq,
                t,
                "palm-mute",
                stepInBar === 0 ? -0.16 : 0.16,
                { sharedPanRouter: guitarPanRouter }
              );
            }
          } else if (stepInBar === 0 || stepInBar === 4) {
            scheduleRockGuitarHit(
              offline,
              guitarAmpIn,
              rootFreq,
              t,
              "power-chord",
              stepInBar === 0 ? -0.2 : 0.2,
              { sharedPanRouter: guitarPanRouter }
            );
          } else if (stepInBar === 2 || (stepInBar === 5 && density !== "minimal")) {
            scheduleRockGuitarHit(
              offline,
              guitarAmpIn,
              rootFreq,
              t,
              "palm-mute",
              -0.12,
              { sharedPanRouter: guitarPanRouter }
            );
          } else if (
            (stepInBar === 6 && density !== "minimal") ||
            ((section === "climax" || density === "rich") && stepInBar === 7 && barIndex % 2 === 1)
          ) {
            const leadNote =
              prog.scalePool[
                (stepInBar + params.melodySeed + barIndex) % prog.scalePool.length
              ];
            scheduleRockGuitarHit(
              offline,
              guitarAmpIn,
              leadNote.freq,
              t,
              "lead",
              0.22,
              { sharedPanRouter: guitarPanRouter }
            );
          }
        }
      }

      if (acousticGuitarBus) {
        if (!(density === "minimal" && stepInBar === 7)) {
          const noteIdx =
            (section === "climax" || density === "rich") && stepInBar === 6
              ? 0
              : acousticOffsets[stepInBar];
          if (noteIdx !== undefined) {
            const mult = stepInBar === 6 ? 4 : 2;
            const freq = activeChord[noteIdx % activeChord.length] * mult;
            scheduleAcousticGuitarPluck(
              offline,
              acousticGuitarBus,
              freq,
              t,
              stepInBar === 6 ? -0.25 : 0.22,
              { skipWoodResonance: true, sharedPanRouter: acousticPanRouter }
            );
          }
        }
      }

      if (pianoBus) {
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
            schedulePianoNote(
              offline,
              pianoBus!,
              f,
              t + idx * 0.025,
              -0.2 + idx * 0.14,
              { skipHammerFilter: true, sharedPanRouter: pianoPanRouter }
            );
          });
        } else if (stepInBar === 4 && !(section === "bridge" && barIndex % 4 < 2)) {
          schedulePianoNote(
            offline,
            pianoBus,
            activeChord[section === "B" ? 3 : 4] * 2,
            t,
            0.15,
            { skipHammerFilter: true, sharedPanRouter: pianoPanRouter }
          );
        } else if (density === "rich" && stepInBar === 6) {
          schedulePianoNote(offline, pianoBus, activeChord[2] * 4, t, -0.18, {
            skipHammerFilter: true,
            sharedPanRouter: pianoPanRouter,
          });
        }
      }

      if (
        bassBus &&
        (stepInBar === 0 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6) &&
        !(density === "minimal" && stepInBar !== 0 && stepInBar !== 4) &&
        !(section === "bridge" && barIndex % 4 < 2 && stepInBar !== 0)
      ) {
        const bassStartSec = useStagedEntry ? chordBarSec * 0.25 : 0;
        if (t >= bassStartSec) {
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
          scheduleBassNote(offline, bassBus, freq, t, dur);
        }
      }

      if (
        violinBus &&
        (stepInBar === 0 || (stepInBar === 4 && density !== "minimal"))
      ) {
        const violinStartSec = useStagedEntry ? chordBarSec * 0.25 : 0;
        const suppressedByPhrase =
          density !== "rich" &&
          hasFlute &&
          (((section === "A" || section === "B") && barIndex % 2 === 1) ||
            (section === "bridge" && barIndex % 4 < 2));
        if (t >= violinStartSec && !suppressedByPhrase) {
          const phraseIdx = Math.floor(gridStep / 4);
          const note =
            prog.scalePool[
              (phraseIdx * 2 + params.melodySeed) % prog.scalePool.length
            ];
          const freq =
            (section === "climax" || density === "rich") && note.freq * 1.5 <= 1180
              ? note.freq * 1.5
              : note.freq;
          const maxDur = Math.max(0.9, Math.min(eighthSec * 3.8, alignedDuration - t - 0.1));
          scheduleViolinNote(offline, violinBus, freq, t, maxDur, -0.2, {
            skipStaticFilters: true,
            sharedVibratoLfo: sharedViolinVibratoLfo,
            sharedPanRouter: violinPanRouter,
          });
        }
      }

      if (
        fluteBus &&
        drumNoiseBuffer &&
        (stepInBar === 2 || (stepInBar === 6 && density !== "minimal"))
      ) {
        const suppressedByPhrase =
          density !== "rich" &&
          hasViolin &&
          (section === "A" || section === "B") &&
          barIndex % 2 === 0;
        if (!suppressedByPhrase) {
          const phraseIdx = Math.floor(gridStep / 4);
          const offset = section === "climax" ? 2 : section === "B" ? 1 : 0;
          const note =
            prog.scalePool[
              (phraseIdx * 3 + 1 + offset + params.melodySeed) % prog.scalePool.length
            ];
          const targetDur = eighthSec * (section === "bridge" ? 3.0 : 2.4);
          const maxDur = Math.max(0.45, Math.min(targetDur, alignedDuration - t - 0.1));
          scheduleFluteNote(
            offline,
            fluteBus,
            drumNoiseBuffer,
            note.freq,
            t,
            maxDur,
            0.24,
            {
              skipStaticFilter: true,
              sharedVibratoLfo: sharedFluteVibratoLfo,
              sharedPanRouter: flutePanRouter,
            }
          );
        }
      }

      if (drumsBus && !(density === "minimal" && stepInBar % 2 === 1)) {
        const drumsStartSec = useStagedEntry ? chordBarSec * 0.5 : 0;
        if (t >= drumsStartSec) {
          scheduleDrumStepForStyle(
            offline,
            drumsBus,
            null,
            params.rhythmStyle,
            stepInBar,
            barIndex,
            t,
            section
          );
        }
      }

      gridStep++;
    }
  }

  // Schedule sonar pulses (only built when enabled)
  if (hasSonar) {
    const sonarBus = offline.createGain();
    sonarBus.gain.value = effSonar * 0.3;
    sonarBus.connect(dryGain);
    if (delay) sonarBus.connect(delay);
    if (reverbSend) sonarBus.connect(reverbSend);
    const sonarPanRouter = createPanRouter(offline, sonarBus);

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

      const osc = offline.createOscillator();
      const env = offline.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq * 1.5, t);
      osc.frequency.exponentialRampToValueAtTime(note.freq * 1.49, t + 2.4);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.22, t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);

      osc.connect(env).connect(sonarPanRouter(pan));
      osc.start(t);
      osc.stop(t + 2.85);
    }
  }

  // Suppress unused warning while documenting full cycle alignment
  void fullCycleSec;

  const renderTimeoutMs = Math.max(
    3500,
    Math.min(6000, Math.round(totalRenderSec * 140))
  );
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let renderedBuffer: AudioBuffer;
  try {
    renderedBuffer = await Promise.race([
      offline.startRendering(),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("OFFLINE_AUDIO_TIMEOUT")),
          renderTimeoutMs
        );
      }),
    ]);
  } catch {
    preferPureJsRenderer = true;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    return renderTrackWithPureJs(
      params,
      safeDurationTarget,
      exportMode,
      exportFormat
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  const foldedBuffer =
    exportMode === "seamless-loop"
      ? foldSeamlessLoopBuffer(offline, renderedBuffer, loopFrames)
      : renderedBuffer;
  const finalBuffer = normalizeRenderedAudioBuffer(foldedBuffer);

  return {
    audioBuffer: finalBuffer,
    exportMode,
    exportFormat,
    actualDurationSeconds:
      Math.round((finalBuffer.length / finalBuffer.sampleRate) * 10) / 10,
  };
}

export async function packageRenderedTrackBuffer(
  buffer: AudioBuffer,
  exportMode: ExportMode,
  exportFormat: AudioExportFormat
): Promise<OptimizedExportResult> {
  return packageOptimizedAudio(buffer, exportMode, exportFormat);
}

export async function renderSynthTrackWav(
  rawParams: SynthParams,
  targetDurationSeconds = 30,
  rawExportMode: ExportMode = "seamless-loop",
  rawExportFormat: AudioExportFormat = "flac",
  onStatus?: (phase: string) => void
): Promise<OptimizedExportResult> {
  onStatus?.("Sintetizando música...");
  const rendered = await renderSynthTrackBuffer(
    rawParams,
    targetDurationSeconds,
    rawExportMode,
    rawExportFormat
  );
  onStatus?.(
    rendered.exportFormat === "mp3"
      ? "Convertendo MP3..."
      : rendered.exportFormat === "flac"
        ? "Compactando FLAC..."
        : rendered.exportFormat === "opus-webm"
          ? "Compactando Opus..."
          : "Finalizando WAV..."
  );
  return packageOptimizedAudio(
    rendered.audioBuffer,
    rendered.exportMode,
    rendered.exportFormat
  );
}

const STEM_DEFINITIONS: Array<{
  id: PreviewInstrumentId;
  slug: string;
  label: string;
  getGain: (p: SynthParams) => number;
}> = [
  { id: "piano", slug: "piano", label: "Piano", getGain: (p) => p.pianoGain },
  { id: "violin", slug: "violino", label: "Violino", getGain: (p) => p.violinGain },
  { id: "acousticGuitar", slug: "violao", label: "Violão", getGain: (p) => p.acousticGuitarGain },
  { id: "flute", slug: "flauta", label: "Flauta", getGain: (p) => p.fluteGain },
  { id: "guitar", slug: "guitarra", label: "Guitarra", getGain: (p) => p.guitarGain },
  { id: "bass", slug: "baixo", label: "Baixo", getGain: (p) => p.bassGain },
  { id: "drums", slug: "bateria", label: "Bateria", getGain: (p) => p.drumsGain },
  { id: "pad", slug: "sintetizador-pad", label: "Sintetizador", getGain: (p) => p.synthPadMix },
  { id: "sub", slug: "subgrave", label: "Subgrave", getGain: (p) => p.subDroneGain },
  { id: "wind", slug: "vento-ambiente", label: "Ambiência", getGain: (p) => p.cosmicWindGain },
  { id: "sonar", slug: "ecos-sonar", label: "Ecos", getGain: (p) => p.sonarPulseGain },
  { id: "arp", slug: "arpejo", label: "Arpejo", getGain: (p) => p.arpeggioGain },
];

export interface StemZipExportResult {
  blob: Blob;
  stemCount: number;
  filenames: string[];
}

export async function renderTrackStemsZip(
  rawParams: SynthParams,
  targetDurationSeconds = 30,
  rawExportMode: ExportMode = "seamless-loop",
  stemFormat: AudioExportFormat = "mp3",
  onProgress?: (completed: number, total: number, currentLabel: string) => void
): Promise<StemZipExportResult> {
  const baseParams = sanitizeEngineParams(rawParams);
  const activeStems = STEM_DEFINITIONS.filter(
    (s) => isInstrumentAudible(s.id, baseParams) && s.getGain(baseParams) > 0.02
  );

  const stemsToRender =
    activeStems.length > 0 ? activeStems : [STEM_DEFINITIONS[0]];
  const entries: ZipEntryInput[] = [];
  const filenames: string[] = [];

  for (let i = 0; i < stemsToRender.length; i++) {
    const stem = stemsToRender[i];
    onProgress?.(i, stemsToRender.length, stem.label);

    const soloParams: SynthParams = {
      ...baseParams,
      soloedInstruments: [stem.id],
      mutedInstruments: [],
    };
    const rendered = await renderSynthTrackBuffer(
      soloParams,
      targetDurationSeconds,
      rawExportMode,
      stemFormat
    );
    const packaged = await packageOptimizedAudio(
      rendered.audioBuffer,
      rendered.exportMode,
      rendered.exportFormat
    );
    const bytes = new Uint8Array(await packaged.blob.arrayBuffer());
    URL.revokeObjectURL(packaged.audioUrl);

    const idxPrefix = String(i + 1).padStart(2, "0");
    const filename = `${idxPrefix}-${stem.slug}.${packaged.fileExtension}`;
    entries.push({ filename, data: bytes });
    filenames.push(filename);
    onProgress?.(i + 1, stemsToRender.length, stem.label);
  }

  return {
    blob: buildUncompressedZipBlob(entries),
    stemCount: entries.length,
    filenames,
  };
}
