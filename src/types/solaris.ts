export type GameMenuState =
  | "TITLE_MENU"
  | "PLAYING"
  | "CONTINUE_EXPEDITION"
  | "CODEX"
  | "AUDIO_SETTINGS";

export type SynthTimbreId =
  | "analog-strings"
  | "fm-bells"
  | "space-organ"
  | "orbital-bass";

export type ArpPatternMode = "ascending" | "pendulum" | "cosmic-scatter";

export type ExportMode = "seamless-loop" | "cinematic";

export type AudioExportFormat = "flac" | "opus-webm" | "wav";

export type RhythmStyle = "rock" | "electronic" | "lofi" | "orchestral";

export type StudioFinish = "clean-studio" | "deep-space" | "retro-lofi";

export type ArrangementStructure = "crescendo" | "steady" | "epic-finale";

export type PreviewInstrumentId =
  | "piano"
  | "violin"
  | "acousticGuitar"
  | "guitar"
  | "bass"
  | "flute"
  | "drums"
  | "pad"
  | "sub"
  | "wind"
  | "sonar"
  | "arp";

export interface SynthParams {
  filterCutoff: number;
  reverbMix: number;
  synthPadMix: number;
  subDroneGain: number;
  cosmicWindGain: number;
  sonarPulseGain: number;
  arpeggioGain: number;
  guitarGain: number;
  acousticGuitarGain: number;
  pianoGain: number;
  violinGain: number;
  bassGain: number;
  fluteGain: number;
  drumsGain: number;
  rhythmStyle: RhythmStyle;
  studioFinish: StudioFinish;
  arrangementStructure?: ArrangementStructure;
  tempoBpm: number;
  progressionIndex: number;
  masterVolume: number;
  synthTimbre: SynthTimbreId;
  arpPatternMode: ArpPatternMode;
  melodySeed: number;
  mutedInstruments?: PreviewInstrumentId[];
  soloedInstruments?: PreviewInstrumentId[];
}

export interface CustomSynthPreset {
  id: string;
  name: string;
  createdAt: string;
  params: SynthParams;
}

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  bpm: number;
  atmosphere: string;
  synthCharacter: string;
  description: string;
  synthConfig: Partial<SynthParams>;
}

export interface GeneratedTrack {
  id: string;
  title: string;
  engineLabel: string;
  description: string;
  audioUrl: string;
  mimeType: string;
  durationSeconds: number;
  bpm: number;
  exportMode: ExportMode;
  timbre: SynthTimbreId;
  byteLength: number;
  format?: AudioExportFormat;
  fileExtension?: string;
  savingsPercent?: number;
  synthParams?: SynthParams;
  createdAt: string;
}

export type ActiveThemeSource =
  | { kind: "synth" }
  | { kind: "track"; trackId: string };
