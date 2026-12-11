import {
  ArrangementStructure,
  ArpPatternMode,
  RhythmStyle,
  StudioFinish,
  SynthParams,
  SynthTimbreId,
  ThemePreset,
} from "../types/solaris";

export const SOLARIS_HERO_IMAGE =
  "/src/assets/images/solaris_title_horizon_1796645936122.jpg";

export const SOLARIS_ALBUM_COVER =
  "/src/assets/images/solaris_album_cover_1796645935885.jpg";

export const DEFAULT_SYNTH_PARAMS: SynthParams = {
  filterCutoff: 1150,
  reverbMix: 0.62,
  synthPadMix: 0.72,
  subDroneGain: 0.52,
  cosmicWindGain: 0.48,
  sonarPulseGain: 0.42,
  arpeggioGain: 0.46,
  guitarGain: 0.45,
  acousticGuitarGain: 0.42,
  pianoGain: 0.5,
  violinGain: 0.44,
  bassGain: 0.48,
  fluteGain: 0.34,
  drumsGain: 0.42,
  rhythmStyle: "rock",
  studioFinish: "clean-studio",
  arrangementStructure: "crescendo",
  tempoBpm: 72,
  progressionIndex: 0,
  masterVolume: 0.75,
  synthTimbre: "analog-strings",
  arpPatternMode: "pendulum",
  melodySeed: 1,
  mutedInstruments: [],
  soloedInstruments: [],
};

export const SYNTH_TIMBRES: Array<{
  id: SynthTimbreId;
  name: string;
  detail: string;
}> = [
  {
    id: "analog-strings",
    name: "Cordas Analógicas",
    detail: "Osciladores quentes com coro estéreo",
  },
  {
    id: "fm-bells",
    name: "Sinos FM Cristalinos",
    detail: "Harmônicos vítreos e brilho etéreo",
  },
  {
    id: "space-organ",
    name: "Órgão Espacial",
    detail: "Registros harmônicos de oitava e quinta",
  },
  {
    id: "orbital-bass",
    name: "Baixo Orbital",
    detail: "Corpo grave denso com ressonância quente",
  },
];

export const ARP_PATTERN_MODES: Array<{
  id: ArpPatternMode;
  name: string;
}> = [
  { id: "ascending", name: "Ascendente" },
  { id: "pendulum", name: "Pendular" },
  { id: "cosmic-scatter", name: "Etéreo Aleatório" },
];

export const RHYTHM_STYLES: Array<{
  id: RhythmStyle;
  name: string;
  detail: string;
}> = [
  {
    id: "rock",
    name: "Rock Limpo",
    detail: "Bumbo marcante, caixa estalada e pratos",
  },
  {
    id: "electronic",
    name: "Eletrônica / Synthwave",
    detail: "Pulso 4x4 dançante, palma/caixa e chimbal rápido",
  },
  {
    id: "lofi",
    name: "Lo-Fi Relaxante",
    detail: "Batida macia, aro suave e balanço calmo",
  },
  {
    id: "orchestral",
    name: "Épica / Orquestral",
    detail: "Tímpanos profundos e pratos cinematográficos",
  },
];

export const STUDIO_FINISHES: Array<{
  id: StudioFinish;
  name: string;
  detail: string;
}> = [
  {
    id: "clean-studio",
    name: "Estúdio Limpo",
    detail: "Som cristalino, definido e sem sobras",
  },
  {
    id: "deep-space",
    name: "Espacial Profundo",
    detail: "Eco amplo e brilho sideral envolvente",
  },
  {
    id: "retro-lofi",
    name: "Retrô Lo-Fi (Fita)",
    detail: "Aveludado e quente como fita cassete",
  },
];

export const ARRANGEMENT_STRUCTURES: Array<{
  id: ArrangementStructure;
  name: string;
  detail: string;
}> = [
  {
    id: "crescendo",
    name: "Crescente",
    detail: "Começa suave, cresce aos poucos e respira",
  },
  {
    id: "steady",
    name: "Constante",
    detail: "Banda completa e energia firme do começo ao fim",
  },
  {
    id: "epic-finale",
    name: "Final Épico",
    detail: "Construção dramática com clímax intenso no final",
  },
];

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "aurora-solar",
    name: "Aurora Solar",
    subtitle: "Tema principal contemplativo · 72 BPM",
    bpm: 72,
    atmosphere: "Vácuo estelar profundo e vento solar suave",
    synthCharacter: "Piano, violino, violão, guitarra rock e bateria em harmonia",
    description:
      "Tema principal da tela inicial de Solaris unindo sintetizadores espaciais, piano expressivo, violino com vibrato, violão dedilhado, guitarra rock e bateria marcante.",
    synthConfig: {
      progressionIndex: 0,
      tempoBpm: 72,
      filterCutoff: 1150,
      reverbMix: 0.64,
      synthPadMix: 0.7,
      subDroneGain: 0.5,
      cosmicWindGain: 0.45,
      sonarPulseGain: 0.38,
      arpeggioGain: 0.42,
      guitarGain: 0.45,
      acousticGuitarGain: 0.42,
      pianoGain: 0.5,
      violinGain: 0.44,
      bassGain: 0.48,
      fluteGain: 0.32,
      drumsGain: 0.46,
      rhythmStyle: "rock",
      studioFinish: "deep-space",
      synthTimbre: "analog-strings",
      arpPatternMode: "pendulum",
    },
  },
  {
    id: "deriva-nebular",
    name: "Deriva Nebular",
    subtitle: "Ambiência etérea de longa exposição · 64 BPM",
    bpm: 64,
    atmosphere: "Nebulosa distante e reverberação sideral ampla",
    synthCharacter: "Violino solista, flauta suave, violão e baixo profundo",
    description:
      "Atmosfera hipnótica e suspensa em Fá maior, destacando violino expressivo, flauta etérea, dedilhado de violão e subgraves profundos.",
    synthConfig: {
      progressionIndex: 1,
      tempoBpm: 64,
      filterCutoff: 780,
      reverbMix: 0.82,
      synthPadMix: 0.64,
      subDroneGain: 0.74,
      cosmicWindGain: 0.68,
      sonarPulseGain: 0.54,
      arpeggioGain: 0.25,
      guitarGain: 0.32,
      acousticGuitarGain: 0.52,
      pianoGain: 0.42,
      violinGain: 0.62,
      bassGain: 0.56,
      fluteGain: 0.54,
      drumsGain: 0.28,
      rhythmStyle: "orchestral",
      studioFinish: "deep-space",
      synthTimbre: "orbital-bass",
      arpPatternMode: "cosmic-scatter",
    },
  },
  {
    id: "ignicao-orbital",
    name: "Ignição Orbital",
    subtitle: "Space Rock cinematográfico · 92 BPM",
    bpm: 92,
    atmosphere: "Órbita baixa sobre estrela dourada",
    synthCharacter: "Guitarra limpa, baixo elétrico, bateria rock e piano",
    description:
      "Variação energética de rock espacial em Dó Lídio com power chords de guitarra limpa, baixo elétrico, bateria rock com pratos, piano e violino épico.",
    synthConfig: {
      progressionIndex: 2,
      tempoBpm: 92,
      filterCutoff: 2150,
      reverbMix: 0.54,
      synthPadMix: 0.76,
      subDroneGain: 0.6,
      cosmicWindGain: 0.34,
      sonarPulseGain: 0.3,
      arpeggioGain: 0.56,
      guitarGain: 0.72,
      acousticGuitarGain: 0.28,
      pianoGain: 0.64,
      violinGain: 0.56,
      bassGain: 0.68,
      fluteGain: 0.2,
      drumsGain: 0.78,
      rhythmStyle: "rock",
      studioFinish: "clean-studio",
      synthTimbre: "space-organ",
      arpPatternMode: "ascending",
    },
  },
  {
    id: "silencio-de-eter",
    name: "Silêncio de Éter",
    subtitle: "Minimalismo meditativo · 58 BPM",
    bpm: 58,
    atmosphere: "Silêncio absoluto entre anéis planetários",
    synthCharacter: "Piano intimista, violão acústico, flauta e sinos suaves",
    description:
      "Tema minimalista e introspectivo combinando piano intimista, violão dedilhado suave, flauta etérea e brisa cósmica.",
    synthConfig: {
      progressionIndex: 3,
      tempoBpm: 58,
      filterCutoff: 960,
      reverbMix: 0.78,
      synthPadMix: 0.54,
      subDroneGain: 0.38,
      cosmicWindGain: 0.42,
      sonarPulseGain: 0.48,
      arpeggioGain: 0.38,
      guitarGain: 0.22,
      acousticGuitarGain: 0.64,
      pianoGain: 0.68,
      violinGain: 0.4,
      bassGain: 0.38,
      fluteGain: 0.46,
      drumsGain: 0.18,
      rhythmStyle: "lofi",
      studioFinish: "retro-lofi",
      synthTimbre: "fm-bells",
      arpPatternMode: "cosmic-scatter",
    },
  },
];

export interface ChordProgression {
  name: string;
  keyLabel: string;
  chords: number[][];
  scalePool: Array<{ freq: number; label: string }>;
}

export const CHORD_PROGRESSIONS: ChordProgression[] = [
  {
    name: "Aurora em Lá Menor",
    keyLabel: "Am9 · Fmaj7 · Cmaj9 · Em7",
    chords: [
      [110.0, 164.81, 220.0, 246.94, 261.63],
      [87.31, 130.81, 174.61, 220.0, 261.63],
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [82.41, 123.47, 164.81, 196.0, 246.94],
    ],
    scalePool: [
      { freq: 440.0, label: "A4" },
      { freq: 493.88, label: "B4" },
      { freq: 523.25, label: "C5" },
      { freq: 587.33, label: "D5" },
      { freq: 659.25, label: "E5" },
      { freq: 783.99, label: "G5" },
      { freq: 880.0, label: "A5" },
      { freq: 987.77, label: "B5" },
    ],
  },
  {
    name: "Nebulosa em Fá Maior",
    keyLabel: "Fmaj9 · Dm9 · Bbmaj7 · Csus4",
    chords: [
      [87.31, 130.81, 174.61, 220.0, 261.63],
      [73.42, 110.0, 146.83, 174.61, 220.0],
      [116.54, 174.61, 220.0, 261.63, 293.66],
      [130.81, 174.61, 196.0, 261.63, 293.66],
    ],
    scalePool: [
      { freq: 349.23, label: "F4" },
      { freq: 392.0, label: "G4" },
      { freq: 440.0, label: "A4" },
      { freq: 523.25, label: "C5" },
      { freq: 587.33, label: "D5" },
      { freq: 659.25, label: "E5" },
      { freq: 698.46, label: "F5" },
      { freq: 783.99, label: "G5" },
    ],
  },
  {
    name: "Eclipse em Dó Lídio",
    keyLabel: "Cmaj7#11 · D/C · Bm7 · Em9",
    chords: [
      [130.81, 196.0, 246.94, 329.63, 369.99],
      [130.81, 146.83, 220.0, 293.66, 369.99],
      [123.47, 185.0, 246.94, 293.66, 369.99],
      [82.41, 123.47, 164.81, 246.94, 329.63],
    ],
    scalePool: [
      { freq: 523.25, label: "C5" },
      { freq: 587.33, label: "D5" },
      { freq: 659.25, label: "E5" },
      { freq: 739.99, label: "F#5" },
      { freq: 783.99, label: "G5" },
      { freq: 880.0, label: "A5" },
      { freq: 987.77, label: "B5" },
      { freq: 1046.5, label: "C6" },
    ],
  },
  {
    name: "Vácuo em Ré Dórico",
    keyLabel: "Dm9 · G13 · Am7 · Cmaj7",
    chords: [
      [73.42, 110.0, 146.83, 174.61, 220.0],
      [98.0, 146.83, 196.0, 246.94, 293.66],
      [110.0, 164.81, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63, 392.0],
    ],
    scalePool: [
      { freq: 293.66, label: "D4" },
      { freq: 349.23, label: "F4" },
      { freq: 392.0, label: "G4" },
      { freq: 440.0, label: "A4" },
      { freq: 493.88, label: "B4" },
      { freq: 523.25, label: "C5" },
      { freq: 587.33, label: "D5" },
      { freq: 659.25, label: "E5" },
    ],
  },
];

export function buildMelodySequence(
  progressionIndex: number,
  mode: ArpPatternMode,
  seed: number
): Array<{ freq: number; label: string }> {
  const prog =
    CHORD_PROGRESSIONS[progressionIndex % CHORD_PROGRESSIONS.length];
  const pool = prog.scalePool;

  // Deterministic PRNG based on seed so live synth and offline WAV match identically
  let state = (seed * 1664525 + 1013904223) >>> 0;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  if (mode === "ascending") {
    const startOffset = seed % 3;
    return Array.from({ length: 8 }, (_, idx) => pool[(idx + startOffset) % pool.length]);
  }

  if (mode === "pendulum") {
    const offset = seed % 2;
    const indices = [0, 2, 4, 6, 7, 5, 3, 1].map(
      (n) => (n + offset) % pool.length
    );
    return indices.map((i) => pool[i]);
  }

  // cosmic-scatter: melodic motif with rests/octave leaps via weighted indices
  const motif: Array<{ freq: number; label: string }> = [];
  let cursor = Math.floor(nextRand() * 3);
  for (let i = 0; i < 8; i++) {
    motif.push(pool[cursor % pool.length]);
    const step = Math.floor(nextRand() * 4) - 1;
    cursor = Math.max(0, Math.min(pool.length - 1, cursor + step + (i % 2)));
  }
  return motif;
}

export interface ExpeditionSector {
  id: string;
  name: string;
  coordinates: string;
  elapsed: string;
  integrity: string;
  description: string;
}

export const EXPEDITION_SECTORS: ExpeditionSector[] = [
  {
    id: "aethelgard",
    name: "Setor Aethelgard",
    coordinates: "RA 18h 36m · DEC +38° 47'",
    elapsed: "04h 18m",
    integrity: "94% Casco",
    description:
      "Órbita alta da estação de retransmissão eclipsada pela corona âmbar.",
  },
  {
    id: "anel-cinzas",
    name: "Anel de Cinzas",
    coordinates: "RA 19h 12m · DEC -12° 04'",
    elapsed: "11h 42m",
    integrity: "81% Casco",
    description:
      "Cinturão de silicato magnetizado onde ecos acústicos se propagam no plasma.",
  },
  {
    id: "nucleo-helio",
    name: "Núcleo de Hélio",
    coordinates: "RA 21h 04m · DEC +05° 19'",
    elapsed: "19h 05m",
    integrity: "68% Casco",
    description:
      "Zona interna próxima à fotosfera de Solaris, região de alta ressonância.",
  },
];

export interface CodexEntry {
  index: string;
  title: string;
  summary: string;
  detail: string;
}

export const CODEX_ENTRIES: CodexEntry[] = [
  {
    index: "01",
    title: "A Estrela Solaris",
    summary: "Anã alaranjada envolta em poeira ressonante.",
    detail:
      "Descoberta na borda externa do Braço de Órion, Solaris emite pulsações magnéticas regulares que podem ser convertidas em harmônicos graves de baixa frequência pelos sensores da nave.",
  },
  {
    index: "02",
    title: "Arquitetura da Trilha Sonora",
    summary: "Fusão entre vácuo espacial e síntese analógica.",
    detail:
      "A identidade sonora de Solaris nasce do contraste entre o silêncio profundo do espaço sideral e o calor orgânico de osciladores analógicos filtrados, ecos de sonar e reverberação de longa cauda.",
  },
  {
    index: "03",
    title: "Protocolo de Escuta Orbital",
    summary: "Telemetria convertida em paisagem sonora.",
    detail:
      "Durante a tela inicial e o voo orbital, o sintetizador adapta o corte do filtro, os pulsos de sonar e o arpejo harmônico conforme a proximidade da coroa estelar.",
  },
];
