import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Dices,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  ARP_PATTERN_MODES,
  buildMelodySequence,
  CHORD_PROGRESSIONS,
  DEFAULT_SYNTH_PARAMS,
  MELODY_DENSITIES,
  RHYTHM_STYLES,
  STUDIO_FINISHES,
  SYNTH_TIMBRES,
  THEME_PRESETS,
} from "../data/presets";
import {
  CustomSynthPreset,
  PreviewInstrumentId,
  SynthParams,
} from "../types/solaris";

const STORAGE_KEY = "solaris_custom_presets_v1";

interface SynthConsoleProps {
  params: SynthParams;
  onChangeParams: (next: Partial<SynthParams>) => void;
  onPreviewInstrument: (instrument: PreviewInstrumentId) => void;
  onStopPreview: () => void;
  isSynthActiveAndPlaying: boolean;
  onToggleSynthPlay: () => void;
  onResetParams: () => void;
}

interface BeginnerInstrumentCard {
  key: keyof Pick<
    SynthParams,
    | "pianoGain"
    | "violinGain"
    | "acousticGuitarGain"
    | "fluteGain"
    | "guitarGain"
    | "bassGain"
    | "drumsGain"
    | "synthPadMix"
  >;
  previewKey: PreviewInstrumentId;
  label: string;
  role: string;
  defaultOnValue: number;
  accentClass: string;
}

const BEGINNER_INSTRUMENTS: BeginnerInstrumentCard[] = [
  {
    key: "pianoGain",
    previewKey: "piano",
    label: "Piano",
    role: "Faz os acordes principais que dão emoção à música.",
    defaultOnValue: 0.56,
    accentClass: "text-amber-400",
  },
  {
    key: "violinGain",
    previewKey: "violin",
    label: "Violino",
    role: "Toca notas longas e expressivas com som de arco.",
    defaultOnValue: 0.5,
    accentClass: "text-amber-400",
  },
  {
    key: "fluteGain",
    previewKey: "flute",
    label: "Flauta Etérea",
    role: "Melodia aérea e suave com vibrato expressivo.",
    defaultOnValue: 0.46,
    accentClass: "text-amber-400",
  },
  {
    key: "acousticGuitarGain",
    previewKey: "acousticGuitar",
    label: "Violão",
    role: "Dedilhado leve e acolhedor no meio da harmonia.",
    defaultOnValue: 0.52,
    accentClass: "text-amber-400",
  },
  {
    key: "guitarGain",
    previewKey: "guitar",
    label: "Guitarra Limpa",
    role: "Power chords e riffs elétricos limpos, zero distorção.",
    defaultOnValue: 0.6,
    accentClass: "text-sky-400",
  },
  {
    key: "bassGain",
    previewKey: "bass",
    label: "Baixo Elétrico",
    role: "Linha de groove encorpada que sustenta o ritmo.",
    defaultOnValue: 0.56,
    accentClass: "text-sky-400",
  },
  {
    key: "drumsGain",
    previewKey: "drums",
    label: "Bateria Dinâmica",
    role: "Muda conforme o estilo escolhido (Rock, Eletrônica, Lo-Fi...).",
    defaultOnValue: 0.64,
    accentClass: "text-sky-400",
  },
  {
    key: "synthPadMix",
    previewKey: "pad",
    label: "Base de Sintetizador",
    role: "Camada contínua de acordes que preenche a harmonia.",
    defaultOnValue: 0.72,
    accentClass: "text-sky-400",
  },
];

function describeTempo(bpm: number): string {
  if (bpm <= 60) return "Bem lenta e calma";
  if (bpm <= 74) return "Ritmo suave";
  if (bpm <= 88) return "Ritmo equilibrado";
  if (bpm <= 106) return "Animada";
  return "Bem rápida e frenética";
}

function describeBrightness(hz: number): string {
  if (hz < 700) return "Bem suave e abafado";
  if (hz < 1400) return "Aveludado";
  if (hz < 2400) return "Equilibrado";
  return "Brilhante e aberto";
}

function describeSpace(reverb: number): string {
  if (reverb < 0.25) return "Som seco e próximo";
  if (reverb < 0.6) return "Eco moderado";
  return "Sala ampla com cauda longa";
}

export const SynthConsole = memo(function SynthConsole({
  params,
  onChangeParams,
  onPreviewInstrument,
  onStopPreview,
  isSynthActiveAndPlaying,
  onToggleSynthPlay,
  onResetParams,
}: SynthConsoleProps) {
  const [studioMode, setStudioMode] = useState<"easy" | "advanced">("easy");
  const [presetName, setPresetName] = useState<string>("");
  const [customPresets, setCustomPresets] = useState<CustomSynthPreset[]>([]);
  const [auditioningId, setAuditioningId] =
    useState<PreviewInstrumentId | null>(null);
  const auditionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomSynthPreset[];
        if (Array.isArray(parsed)) {
          setCustomPresets(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }

    return () => {
      if (auditionTimerRef.current !== null) {
        window.clearTimeout(auditionTimerRef.current);
      }
    };
  }, []);

  const triggerAudition = (
    instrument: PreviewInstrumentId,
    forceRestart = false
  ) => {
    if (!forceRestart && auditioningId === instrument) {
      if (auditionTimerRef.current !== null) {
        window.clearTimeout(auditionTimerRef.current);
        auditionTimerRef.current = null;
      }
      setAuditioningId(null);
      onStopPreview();
      return;
    }

    onPreviewInstrument(instrument);
    setAuditioningId(instrument);
    if (auditionTimerRef.current !== null) {
      window.clearTimeout(auditionTimerRef.current);
    }
    auditionTimerRef.current = window.setTimeout(() => {
      auditionTimerRef.current = null;
      setAuditioningId(null);
    }, 2300);
  };

  const soloedList = params.soloedInstruments ?? [];
  const mutedList = params.mutedInstruments ?? [];
  const hasAnySolo = soloedList.length > 0;
  const hasSoloOrMute = hasAnySolo || mutedList.length > 0;

  const toggleSoloInstrument = (instrument: PreviewInstrumentId) => {
    const exists = soloedList.includes(instrument);
    const nextSolo = exists
      ? soloedList.filter((id) => id !== instrument)
      : [...soloedList, instrument];
    const nextMuted = exists
      ? mutedList
      : mutedList.filter((id) => id !== instrument);
    onChangeParams({
      soloedInstruments: nextSolo,
      mutedInstruments: nextMuted,
    });
  };

  const toggleMuteInstrument = (instrument: PreviewInstrumentId) => {
    const exists = mutedList.includes(instrument);
    const nextMuted = exists
      ? mutedList.filter((id) => id !== instrument)
      : [...mutedList, instrument];
    const nextSolo = exists
      ? soloedList
      : soloedList.filter((id) => id !== instrument);
    onChangeParams({
      mutedInstruments: nextMuted,
      soloedInstruments: nextSolo,
    });
  };

  const clearSoloMute = () => {
    onChangeParams({ soloedInstruments: [], mutedInstruments: [] });
  };

  const renderSoloMuteControls = (
    instrument: PreviewInstrumentId,
    label: string
  ) => {
    const isSoloed = soloedList.includes(instrument);
    const isMuted = mutedList.includes(instrument);
    return (
      <div className="inline-flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => toggleSoloInstrument(instrument)}
          aria-pressed={isSoloed}
          title={isSoloed ? `Remover solo de ${label}` : `Ouvir só ${label} (Solo)`}
          className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
            isSoloed
              ? "bg-sky-400 border-sky-300 text-slate-950"
              : "bg-[#07090E]/80 border-white/15 text-slate-400 hover:text-sky-300 hover:border-sky-400/50"
          }`}
        >
          S
        </button>
        <button
          type="button"
          onClick={() => toggleMuteInstrument(instrument)}
          aria-pressed={isMuted}
          title={isMuted ? `Reativar ${label}` : `Silenciar ${label} (Mudo)`}
          className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
            isMuted
              ? "bg-rose-500/90 border-rose-400 text-white"
              : "bg-[#07090E]/80 border-white/15 text-slate-400 hover:text-rose-300 hover:border-rose-400/50"
          }`}
        >
          M
        </button>
      </div>
    );
  };

  const renderAdvAuditionBtn = (
    instrument: PreviewInstrumentId,
    title: string,
    accent: "amber" | "sky"
  ) => {
    const active = auditioningId === instrument;
    return (
      <div className="inline-flex items-center gap-1.5">
        {renderSoloMuteControls(instrument, title)}
        <button
          type="button"
          onClick={() => triggerAudition(instrument)}
          title={active ? `Parar prévia de ${title}` : `Testar ${title}`}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
            active
              ? accent === "sky"
                ? "bg-sky-500/25 border-sky-400 text-sky-200"
                : "bg-amber-500/25 border-amber-400 text-amber-200"
              : "bg-[#0E131E] border-white/10 text-slate-300 hover:border-white/30 hover:text-white"
          }`}
        >
          <Volume2 className={`w-3 h-3 ${active ? "animate-pulse" : ""}`} />
          <span>{active ? "Parar" : "Testar"}</span>
        </button>
      </div>
    );
  };

  const persistPresets = (next: CustomSynthPreset[]) => {
    setCustomPresets(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;

    const item: CustomSynthPreset = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      createdAt: new Date().toLocaleDateString("pt-BR"),
      params: { ...params },
    };

    persistPresets([item, ...customPresets].slice(0, 8));
    setPresetName("");
  };

  const handleDeletePreset = (id: string) => {
    persistPresets(customPresets.filter((p) => p.id !== id));
  };

  const handleSurpriseCombination = () => {
    const randomPreset =
      THEME_PRESETS[Math.floor(Math.random() * THEME_PRESETS.length)];
    onChangeParams({
      ...randomPreset.synthConfig,
      melodySeed: params.melodySeed + 1,
    });
  };

  const motifNotes = useMemo(
    () =>
      studioMode === "advanced"
        ? buildMelodySequence(
            params.progressionIndex,
            params.arpPatternMode,
            params.melodySeed
          )
        : [],
    [studioMode, params.progressionIndex, params.arpPatternMode, params.melodySeed]
  );

  return (
    <section
      id="sintetizador"
      className="rounded-xl border border-white/10 bg-[#0E131E] p-6 sm:p-8 space-y-8"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-wider text-sky-400">
            Passo 2 · Escolha os Instrumentos e o Ritmo
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 text-balance">
            {studioMode === "easy"
              ? "Monte sua Música sem Complicação"
              : "Escultura Sonora, Instrumentos e Melodia"}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {studioMode === "easy"
              ? "Clique em Testar Som para ouvir qualquer instrumento sozinho, ligue os que gostar e aperte Ouvir Agora para escutar tudo junto."
              : "Controle cada instrumento em tempo real — guitarra limpa, baixo elétrico, flauta etérea, violão, piano, violino, bateria multi-estilo e sintetizadores."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Alternar entre modo fácil e avançado"
            className="inline-flex items-center p-1 rounded-lg bg-[#07090E] border border-white/10"
          >
            <button
              type="button"
              onClick={() => setStudioMode("easy")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                studioMode === "easy"
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Modo Fácil</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode("advanced")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                studioMode === "advanced"
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Modo Avançado</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onResetParams}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:border-white/30 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Padrão</span>
          </button>

          <button
            type="button"
            onClick={onToggleSynthPlay}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            {isSynthActiveAndPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pausar Som</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Ouvir Agora</span>
              </>
            )}
          </button>
        </div>
      </div>

      {studioMode === "easy" ? (
        <div className="space-y-6">
          {/* Quick action helper strip */}
          <div className="rounded-lg border border-white/10 bg-[#07090E]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-300 leading-relaxed">
              Use <span className="text-sky-300 font-medium">Testar Som</span>{" "}
              para ouvir um instrumento sozinho antes de misturar com a banda.
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onChangeParams({
                    arpPatternMode: "cosmic-scatter",
                    melodySeed: params.melodySeed + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Trocar Melodia</span>
              </button>
              <button
                type="button"
                onClick={handleSurpriseCombination}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/20 border border-sky-400/40 hover:bg-sky-500/30 text-sky-200 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Mistura Surpresa</span>
              </button>
            </div>
          </div>

          {/* Beginner instrument cards */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-300">
                1. Teste e escolha os instrumentos da música (use <span className="text-sky-300">S</span> para Solo ou <span className="text-rose-300">M</span> para Silenciar)
              </div>
              {hasSoloOrMute && (
                <button
                  type="button"
                  onClick={clearSoloMute}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 transition-colors"
                >
                  Limpar Solo / Silenciados
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {BEGINNER_INSTRUMENTS.map((inst) => {
                const value = params[inst.key];
                const isOn = value > 0.02;
                const isAuditioning = auditioningId === inst.previewKey;
                const isSoloed = soloedList.includes(inst.previewKey);
                const isMuted = mutedList.includes(inst.previewKey);
                const silencedByOtherSolo = hasAnySolo && !isSoloed;
                const effectivelyAudible = isOn && !isMuted && !silencedByOtherSolo;

                return (
                  <div
                    key={inst.key}
                    className={`rounded-lg border p-4 space-y-3 transition-colors ${
                      isSoloed
                        ? "bg-[#131A29] border-sky-400/75"
                        : effectivelyAudible
                          ? "bg-[#131A29] border-amber-400/45"
                          : "bg-[#07090E]/60 border-white/10 opacity-75"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-100">
                          {inst.label}
                        </div>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {inst.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = isOn ? 0 : inst.defaultOnValue;
                          onChangeParams({ [inst.key]: nextVal });
                          if (!isOn && !isSynthActiveAndPlaying) {
                            triggerAudition(inst.previewKey);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isOn
                            ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                            : "bg-white/10 text-slate-300 hover:bg-white/15"
                        }`}
                      >
                        {isOn ? "Ligado" : "Desligado"}
                      </button>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">
                          {isMuted
                            ? "Silenciado"
                            : silencedByOtherSolo
                              ? "Em espera (Solo ativo)"
                              : "Volume"}
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            effectivelyAudible ? inst.accentClass : "text-slate-500"
                          }`}
                        >
                          {Math.round(value * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={value}
                        onChange={(e) =>
                          onChangeParams({
                            [inst.key]: Number(e.target.value),
                          })
                        }
                        aria-label={`Volume de ${inst.label}`}
                        className="w-full solaris-slider"
                      />

                      <div className="pt-1 flex items-center gap-2">
                        {renderSoloMuteControls(inst.previewKey, inst.label)}
                        <button
                          type="button"
                          onClick={() => triggerAudition(inst.previewKey)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                            isAuditioning
                              ? "bg-sky-500/20 border-sky-400 text-sky-200"
                              : "bg-[#07090E]/70 border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
                          }`}
                        >
                          <Volume2
                            className={`w-3.5 h-3.5 ${isAuditioning ? "animate-pulse" : ""}`}
                          />
                          <span>
                            {isAuditioning ? "Parar" : "Testar Som"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rhythm, Scale (8 tones), Density & Finish */}
          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-300">
              2. Escolha o estilo da batida, o tom harmônico e a densidade das notas
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg border border-white/10 bg-[#07090E]/60 p-4 space-y-2.5">
                <div className="text-xs font-medium text-slate-200">
                  Estilo da Bateria / Ritmo
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RHYTHM_STYLES.map((style) => {
                    const active = params.rhythmStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => {
                          onChangeParams({ rhythmStyle: style.id });
                          if (!isSynthActiveAndPlaying) {
                            triggerAudition("drums", true);
                          }
                        }}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          active
                            ? "bg-[#131A29] border-sky-400/75 text-slate-100"
                            : "bg-[#0E131E]/60 border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="text-xs font-semibold">{style.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {style.detail}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#07090E]/60 p-4 space-y-2.5">
                <div className="text-xs font-medium text-slate-200">
                  Densidade das Notas & Acabamento
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MELODY_DENSITIES.map((dens) => {
                    const active = (params.melodyDensity ?? "balanced") === dens.id;
                    return (
                      <button
                        key={dens.id}
                        type="button"
                        onClick={() => onChangeParams({ melodyDensity: dens.id })}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          active
                            ? "bg-[#131A29] border-amber-400/75 text-slate-100"
                            : "bg-[#0E131E]/60 border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="text-xs font-semibold">{dens.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {dens.detail}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  {STUDIO_FINISHES.map((finish) => {
                    const active = params.studioFinish === finish.id;
                    return (
                      <button
                        key={finish.id}
                        type="button"
                        onClick={() =>
                          onChangeParams({ studioFinish: finish.id })
                        }
                        className={`text-left p-2 rounded-lg border transition-colors ${
                          active
                            ? "bg-[#131A29] border-sky-400/75 text-slate-100"
                            : "bg-[#0E131E]/60 border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {finish.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#07090E]/60 p-4 space-y-2.5">
              <div className="text-xs font-medium text-slate-200">
                Tom e Escala da Música (8 Progressões Harmônicas)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {CHORD_PROGRESSIONS.map((prog, index) => {
                  const active = params.progressionIndex === index;
                  return (
                    <button
                      key={prog.name}
                      type="button"
                      onClick={() => onChangeParams({ progressionIndex: index })}
                      className={`text-left p-2.5 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-amber-400/75 text-slate-100"
                          : "bg-[#0E131E]/60 border-white/10 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{prog.name}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                        {prog.keyLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-300">
              3. Ajuste a sensação geral da música
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="easy-tempo"
                    className="text-slate-200 font-medium"
                  >
                    Velocidade da Música
                  </label>
                  <span className="font-mono tabular-nums text-amber-400">
                    {describeTempo(params.tempoBpm)}
                  </span>
                </div>
                <input
                  id="easy-tempo"
                  type="range"
                  min={48}
                  max={140}
                  step={1}
                  value={params.tempoBpm}
                  onChange={(e) =>
                    onChangeParams({ tempoBpm: Number(e.target.value) })
                  }
                  className="w-full solaris-slider"
                />
                <p className="text-xs text-slate-500">
                  Esquerda deixa mais relaxante; direita deixa com mais energia.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="easy-brightness"
                    className="text-slate-200 font-medium"
                  >
                    Suavidade ou Brilho
                  </label>
                  <span className="font-mono tabular-nums text-amber-400">
                    {describeBrightness(params.filterCutoff)}
                  </span>
                </div>
                <input
                  id="easy-brightness"
                  type="range"
                  min={180}
                  max={4200}
                  step={10}
                  value={params.filterCutoff}
                  onChange={(e) =>
                    onChangeParams({ filterCutoff: Number(e.target.value) })
                  }
                  className="w-full solaris-slider"
                />
                <p className="text-xs text-slate-500">
                  Controla se o som fica mais fechado e suave ou bem brilhante.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="easy-space"
                    className="text-slate-200 font-medium"
                  >
                    Tamanho do Espaço (Eco)
                  </label>
                  <span className="font-mono tabular-nums text-sky-400">
                    {describeSpace(params.reverbMix)}
                  </span>
                </div>
                <input
                  id="easy-space"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.reverbMix}
                  onChange={(e) =>
                    onChangeParams({ reverbMix: Number(e.target.value) })
                  }
                  className="w-full solaris-slider"
                />
                <p className="text-xs text-slate-500">
                  Aumente para deixar os instrumentos com mais profundidade e eco.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Timbre & Chord Progression Selection */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-400">
                Timbre Principal do Sintetizador
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SYNTH_TIMBRES.map((timbre) => {
                  const active = params.synthTimbre === timbre.id;
                  return (
                    <button
                      key={timbre.id}
                      type="button"
                      onClick={() => {
                        onChangeParams({ synthTimbre: timbre.id });
                        if (!isSynthActiveAndPlaying) {
                          triggerAudition("pad", true);
                        }
                      }}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-amber-400/75"
                          : "bg-[#07090E]/60 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-100">
                        {timbre.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {timbre.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-400">
                Progressão Harmônica (8 Escalas)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CHORD_PROGRESSIONS.map((prog, index) => {
                  const active = params.progressionIndex === index;
                  return (
                    <button
                      key={prog.name}
                      type="button"
                      onClick={() => onChangeParams({ progressionIndex: index })}
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-sky-400/70"
                          : "bg-[#07090E]/60 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {prog.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                        {prog.keyLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Melody, Density & Arpeggio Generator */}
          <div className="rounded-lg border border-white/10 bg-[#07090E]/60 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-300">
                  Desenho Melódico e Densidade Musical
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ARP_PATTERN_MODES.map((mode) => {
                    const active = params.arpPatternMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onChangeParams({ arpPatternMode: mode.id })}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? "bg-sky-500/20 text-sky-300 border-sky-400/60"
                            : "bg-[#0E131E] text-slate-300 border-white/10 hover:border-white/25"
                        }`}
                      >
                        {mode.name}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      onChangeParams({
                        arpPatternMode: "cosmic-scatter",
                        melodySeed: params.melodySeed + 1,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Sortear Nova Melodia</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {MELODY_DENSITIES.map((dens) => {
                  const active = (params.melodyDensity ?? "balanced") === dens.id;
                  return (
                    <button
                      key={dens.id}
                      type="button"
                      onClick={() => onChangeParams({ melodyDensity: dens.id })}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? "bg-amber-500/20 text-amber-300 border-amber-400/60"
                          : "bg-[#0E131E] text-slate-300 border-white/10 hover:border-white/25"
                      }`}
                    >
                      Densidade: {dens.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1 lg:text-right">
              <div className="text-xs text-slate-400">
                Sequência Ativa (8 notas)
              </div>
              <div className="text-xs font-mono tabular-nums text-amber-300">
                {motifNotes.map((n) => n.label).join(" · ")}
              </div>
            </div>
          </div>

          {/* Rhythm Style & Studio Finish Selectors in Advanced Mode */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-400">
                Estilo de Ritmo & Bateria
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {RHYTHM_STYLES.map((style) => {
                  const active = params.rhythmStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        onChangeParams({ rhythmStyle: style.id });
                        if (!isSynthActiveAndPlaying) {
                          triggerAudition("drums", true);
                        }
                      }}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-sky-400/75"
                          : "bg-[#07090E]/60 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-100">
                        {style.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {style.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-400">
                Acabamento Sonoro de Masterização
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {STUDIO_FINISHES.map((finish) => {
                  const active = params.studioFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => onChangeParams({ studioFinish: finish.id })}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-amber-400/75"
                          : "bg-[#07090E]/60 border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-100">
                        {finish.name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {finish.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* All Instrument & Synth Parameter Sliders */}
          {hasSoloOrMute && (
            <div className="rounded-lg border border-sky-400/35 bg-sky-950/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200">
              <span>
                {hasAnySolo
                  ? `Solo ativo (${soloedList.length})`
                  : `${mutedList.length} instrumento(s) silenciado(s)`}
              </span>
              <button
                type="button"
                onClick={clearSoloMute}
                className="px-2.5 py-1 rounded-md bg-sky-500/20 border border-sky-400/40 hover:bg-sky-500/30 text-sky-100 text-[11px] font-medium transition-colors"
              >
                Limpar Solo / Silenciados
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-piano"
                  className="text-slate-300 font-medium"
                >
                  Piano Expressivo
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("piano", "Piano", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.pianoGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-piano"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.pianoGain}
                onChange={(e) =>
                  onChangeParams({ pianoGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Acordes de piano com harmônicos suaves.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-violin"
                  className="text-slate-300 font-medium"
                >
                  Violino Solo
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("violin", "Violino", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.violinGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-violin"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.violinGain}
                onChange={(e) =>
                  onChangeParams({ violinGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Frases sustentadas com arco e vibrato.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-acoustic"
                  className="text-slate-300 font-medium"
                >
                  Violão Acústico
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("acousticGuitar", "Violão", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.acousticGuitarGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-acoustic"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.acousticGuitarGain}
                onChange={(e) =>
                  onChangeParams({ acousticGuitarGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Dedilhado orgânico quente e natural.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-guitar"
                  className="text-slate-300 font-medium"
                >
                  Guitarra Limpa
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("guitar", "Guitarra Limpa", "sky")}
                  <span className="font-mono tabular-nums text-sky-400">
                    {Math.round(params.guitarGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-guitar"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.guitarGain}
                onChange={(e) =>
                  onChangeParams({ guitarGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Power chords, palm-mute e riff elétrico 100% limpo.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-bass"
                  className="text-slate-300 font-medium"
                >
                  Baixo Elétrico
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("bass", "Baixo Elétrico", "sky")}
                  <span className="font-mono tabular-nums text-sky-400">
                    {Math.round(params.bassGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-bass"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.bassGain}
                onChange={(e) =>
                  onChangeParams({ bassGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Grave encorpado e groove sincronizado com a bateria.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-flute"
                  className="text-slate-300 font-medium"
                >
                  Flauta Etérea
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("flute", "Flauta Etérea", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.fluteGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-flute"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.fluteGain}
                onChange={(e) =>
                  onChangeParams({ fluteGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Melodia cristalina com vibrato suave de sopro.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-drums"
                  className="text-slate-300 font-medium"
                >
                  Bateria Dinâmica
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("drums", "Bateria", "sky")}
                  <span className="font-mono tabular-nums text-sky-400">
                    {Math.round(params.drumsGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-drums"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.drumsGain}
                onChange={(e) =>
                  onChangeParams({ drumsGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Volume do kit escolhido (Rock, Eletrônica, Lo-Fi ou Orquestral).
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="synth-cutoff"
                  className="text-slate-300 font-medium"
                >
                  Corte do Filtro
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {Math.round(params.filterCutoff)} Hz
                </span>
              </div>
              <input
                id="synth-cutoff"
                type="range"
                min={180}
                max={4200}
                step={10}
                value={params.filterCutoff}
                onChange={(e) =>
                  onChangeParams({ filterCutoff: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Brilho e abertura harmônica dos sintetizadores.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="synth-reverb"
                  className="text-slate-300 font-medium"
                >
                  Reverberação / Ambiência
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {Math.round(params.reverbMix * 100)}%
                </span>
              </div>
              <input
                id="synth-reverb"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.reverbMix}
                onChange={(e) =>
                  onChangeParams({ reverbMix: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Profundidade e cauda acústica da sala.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-pad"
                  className="text-slate-300 font-medium"
                >
                  Camada de Sintetizador
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("pad", "Sintetizador", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.synthPadMix * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-pad"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.synthPadMix}
                onChange={(e) =>
                  onChangeParams({ synthPadMix: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Volume dos acordes polifônicos de 5 vozes.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-sub"
                  className="text-slate-300 font-medium"
                >
                  Subgrave Contínuo
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("sub", "Subgrave", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.subDroneGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-sub"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.subDroneGain}
                onChange={(e) =>
                  onChangeParams({ subDroneGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Base subgrave contínua ancorada na tônica.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-wind"
                  className="text-slate-300 font-medium"
                >
                  Brisa Atmosférica Estéreo
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("wind", "Brisa Atmosférica", "sky")}
                  <span className="font-mono tabular-nums text-sky-400">
                    {Math.round(params.cosmicWindGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-wind"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.cosmicWindGain}
                onChange={(e) =>
                  onChangeParams({ cosmicWindGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Textura ambiente filtrada com varredura estéreo.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-sonar"
                  className="text-slate-300 font-medium"
                >
                  Ecos Harmônicos L/R
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("sonar", "Ecos Harmônicos", "sky")}
                  <span className="font-mono tabular-nums text-sky-400">
                    {Math.round(params.sonarPulseGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-sonar"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.sonarPulseGain}
                onChange={(e) =>
                  onChangeParams({ sonarPulseGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Ecos distantes alternando nos canais L/R.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="synth-arp"
                  className="text-slate-300 font-medium"
                >
                  Arpejo Melódico
                </label>
                <div className="flex items-center gap-2">
                  {renderAdvAuditionBtn("arp", "Arpejo Melódico", "amber")}
                  <span className="font-mono tabular-nums text-amber-400">
                    {Math.round(params.arpeggioGain * 100)}%
                  </span>
                </div>
              </div>
              <input
                id="synth-arp"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={params.arpeggioGain}
                onChange={(e) =>
                  onChangeParams({ arpeggioGain: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Notas cristalinas com eco em atraso estéreo.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#07090E]/60 p-4">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="synth-bpm"
                  className="text-slate-300 font-medium"
                >
                  Andamento do Pulso
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {params.tempoBpm} BPM
                </span>
              </div>
              <input
                id="synth-bpm"
                type="range"
                min={48}
                max={140}
                step={1}
                value={params.tempoBpm}
                onChange={(e) =>
                  onChangeParams({ tempoBpm: Number(e.target.value) })
                }
                className="w-full solaris-slider"
              />
              <p className="text-xs text-slate-500">
                Cadência das mudanças harmônicas e arpejo.
              </p>
            </div>
          </div>

          {/* Saved Custom Presets (localStorage) */}
          <div className="border-t border-white/10 pt-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Presets Personalizados (Salvos no Navegador)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Salve suas combinações favoritas de instrumentos, timbre e
                  melodia para reutilizar depois.
                </p>
              </div>

              <form onSubmit={handleSavePreset} className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Nome do preset..."
                  aria-label="Nome do preset personalizado"
                  className="w-48 sm:w-56 rounded-lg bg-[#07090E] border border-white/15 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!presetName.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Salvar Preset</span>
                </button>
              </form>
            </div>

            {customPresets.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {customPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#07090E]/70 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onChangeParams({
                          ...DEFAULT_SYNTH_PARAMS,
                          ...preset.params,
                        })
                      }
                      className="text-left min-w-0 flex-1 hover:text-amber-300 transition-colors"
                    >
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {preset.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {preset.params.tempoBpm} BPM · {preset.createdAt}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(preset.id)}
                      aria-label={`Remover preset ${preset.name}`}
                      className="p-1.5 rounded text-slate-500 hover:text-rose-400 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="text-xs text-slate-500 font-mono tabular-nums">
              Referência padrão: {DEFAULT_SYNTH_PARAMS.filterCutoff} Hz ·{" "}
              {DEFAULT_SYNTH_PARAMS.tempoBpm} BPM ·{" "}
              {Math.round(DEFAULT_SYNTH_PARAMS.reverbMix * 100)}% Reverberação
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
