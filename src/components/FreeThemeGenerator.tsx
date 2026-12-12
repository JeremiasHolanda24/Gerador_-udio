import { memo, useEffect, useState } from "react";
import {
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  interpretMusicPrompt,
  interpretMusicPromptWithAI,
  PromptInterpretation,
} from "../audio/promptToMusic";
import {
  isInstrumentAudible,
  renderSynthTrackWav,
} from "../audio/solarisSynthEngine";
import {
  ARRANGEMENT_STRUCTURES,
  RHYTHM_STYLES,
  STUDIO_ALBUM_COVER,
  THEME_PRESETS,
} from "../data/presets";
import {
  AudioExportFormat,
  ExportMode,
  GeneratedTrack,
  SynthParams,
} from "../types/solaris";

export interface RemixDraftSeed {
  title: string;
  description: string;
  exportMode: ExportMode;
  exportFormat: AudioExportFormat;
  sourceTitle: string;
  nonce: number;
}

const PRESET_MOOD_HINTS: Record<string, string> = {
  "aurora-contemplativa": "Clima equilibrado e envolvente · Bom para começar",
  "horizonte-sonhador": "Clima sonhador e profundo · Violino e flauta",
  "energia-cinematica": "Clima épico e vibrante · Guitarra, baixo e bateria",
  "acustico-relaxante": "Clima calmo e relaxante · Piano, violão e Lo-Fi",
};

const QUICK_PROMPT_EXAMPLES = [
  "Música animada e metálica com sons frenéticos",
  "Eletrônica synthwave animada com baixo e flauta",
  "Calma e emocionante com piano, violino e flauta",
  "Lo-fi relaxante com violão suave sem bateria",
];

interface FreeThemeGeneratorProps {
  synthParams: SynthParams;
  isSynthActiveAndPlaying: boolean;
  remixDraft?: RemixDraftSeed | null;
  onToggleSynthPlay: () => void;
  onJumpToSynth: () => void;
  onApplyPresetToSynth: (next: Partial<SynthParams>) => void;
  onApplyPromptAndPlay: (next: Partial<SynthParams>) => void;
  onBeforeGenerate?: () => void;
  onTrackGenerated: (
    track: GeneratedTrack,
    audioBuffer?: AudioBuffer,
    audioBlob?: Blob
  ) => void;
}

export const FreeThemeGenerator = memo(function FreeThemeGenerator({
  synthParams,
  isSynthActiveAndPlaying,
  remixDraft,
  onToggleSynthPlay,
  onJumpToSynth,
  onApplyPresetToSynth,
  onApplyPromptAndPlay,
  onBeforeGenerate,
  onTrackGenerated,
}: FreeThemeGeneratorProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    THEME_PRESETS[0].id
  );
  const [creativePrompt, setCreativePrompt] = useState<string>("");
  const [lastAppliedPrompt, setLastAppliedPrompt] = useState<string>("");
  const [promptFeedback, setPromptFeedback] = useState<string[] | null>(null);
  const [promptSource, setPromptSource] = useState<"ai" | "local" | null>(null);
  const [isInterpretingAI, setIsInterpretingAI] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState<string | null>(null);
  const [trackTitle, setTrackTitle] = useState<string>(
    THEME_PRESETS[0].name
  );
  const [description, setDescription] = useState<string>(
    THEME_PRESETS[0].description
  );
  const [durationSeconds, setDurationSeconds] = useState<15 | 30 | 60>(30);
  const [exportMode, setExportMode] = useState<ExportMode>("seamless-loop");
  const [exportFormat, setExportFormat] = useState<AudioExportFormat>("mp3");
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [coverImgFailed, setCoverImgFailed] = useState<boolean>(false);

  useEffect(() => {
    if (!remixDraft) return;
    setSelectedPresetId("");
    setTrackTitle(remixDraft.title);
    setDescription(remixDraft.description);
    setExportMode(remixDraft.exportMode);
    setExportFormat(remixDraft.exportFormat);
    setCreativePrompt("");
    setLastAppliedPrompt("");
    setPromptFeedback(null);
    setPromptSource(null);
    setAiError(null);
    setErrorMessage(null);
    setCreatedNotice(
      `Faixa "${remixDraft.sourceTitle}" carregada no sintetizador para edição e remixagem.`
    );
  }, [remixDraft]);

  const activeInstruments: string[] = [];
  if (synthParams.pianoGain > 0.02 && isInstrumentAudible("piano", synthParams))
    activeInstruments.push("Piano");
  if (synthParams.violinGain > 0.02 && isInstrumentAudible("violin", synthParams))
    activeInstruments.push("Violino");
  if (synthParams.fluteGain > 0.02 && isInstrumentAudible("flute", synthParams))
    activeInstruments.push("Flauta");
  if (
    synthParams.acousticGuitarGain > 0.02 &&
    isInstrumentAudible("acousticGuitar", synthParams)
  )
    activeInstruments.push("Violão");
  if (synthParams.guitarGain > 0.02 && isInstrumentAudible("guitar", synthParams))
    activeInstruments.push("Guitarra Limpa");
  if (synthParams.bassGain > 0.02 && isInstrumentAudible("bass", synthParams))
    activeInstruments.push("Baixo");
  if (synthParams.drumsGain > 0.02 && isInstrumentAudible("drums", synthParams))
    activeInstruments.push("Bateria");
  if (synthParams.synthPadMix > 0.02 && isInstrumentAudible("pad", synthParams))
    activeInstruments.push("Sintetizador");

  const activeRhythmLabel =
    RHYTHM_STYLES.find((r) => r.id === synthParams.rhythmStyle)?.name ??
    "Rock Limpo";
  const activeStructureLabel =
    ARRANGEMENT_STRUCTURES.find(
      (s) => s.id === (synthParams.arrangementStructure ?? "crescendo")
    )?.name ?? "Crescente";

  const commitInterpretation = (
    result: PromptInterpretation,
    promptText: string
  ) => {
    setSelectedPresetId("");
    setLastAppliedPrompt(promptText);
    setTrackTitle(result.suggestedTitle);
    setDescription(promptText);
    setExportMode(result.recommendedMode);
    setPromptFeedback(result.appliedSummary);
    setPromptSource(result.source);
    setAiError(null);
    setErrorMessage(null);
  };

  const applyPromptSettingsLocal = (promptText: string) => {
    const result = interpretMusicPrompt(promptText, synthParams.melodySeed);
    commitInterpretation(result, promptText);
    return result;
  };

  const handleApplyCreativePromptLocal = (promptOverride?: string) => {
    const sourceText = (promptOverride ?? creativePrompt).trim();
    if (!sourceText) return;
    const result = applyPromptSettingsLocal(sourceText);
    setCreatedNotice(null);
    onApplyPromptAndPlay(result.patch);
  };

  const handleInterpretWithAI = async () => {
    const sourceText = creativePrompt.trim();
    if (!sourceText || isInterpretingAI) return;
    onBeforeGenerate?.();
    setIsInterpretingAI(true);
    setAiError(null);

    try {
      const response = await interpretMusicPromptWithAI(
        sourceText,
        synthParams.melodySeed
      );

      if (!response.ok) {
        setAiError(response.error);
        return;
      }

      commitInterpretation(response.result, sourceText);
      setCreatedNotice(null);
      onApplyPromptAndPlay(response.result.patch);
    } catch {
      setAiError(
        "Erro inesperado ao interpretar com a IA. Você pode criar sua música agora clicando em \"Criar Música Agora\"."
      );
    } finally {
      setIsInterpretingAI(false);
    }
  };

  const renderAndCreateTrack = async (
    paramsToRender: SynthParams,
    titleToUse: string,
    descriptionToUse: string,
    modeToUse: ExportMode
  ) => {
    if (isRendering) return;
    onBeforeGenerate?.();
    setIsRendering(true);
    setRenderStatus("Preparando áudio...");
    setErrorMessage(null);

    await new Promise<void>((resolve) => setTimeout(resolve, 20));

    let hardTimeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const rendered = await Promise.race([
        renderSynthTrackWav(
          paramsToRender,
          durationSeconds,
          modeToUse,
          exportFormat,
          (phase) => setRenderStatus(phase)
        ),
        new Promise<never>((_, reject) => {
          hardTimeoutId = setTimeout(
            () =>
              reject(
                new Error(
                  "A renderização demorou além do esperado neste navegador. Tente duração de ~15s ou ~30s ou formato WAV."
                )
              ),
            20000
          );
        }),
      ]);

      const finalTitle = titleToUse.trim() || "Minha Música";
      const newTrack: GeneratedTrack = {
        id: `track-${Date.now()}`,
        title: finalTitle,
        engineLabel: rendered.engineLabel,
        description:
          descriptionToUse.trim() || "Música criada no estúdio.",
        audioUrl: rendered.audioUrl,
        mimeType: rendered.mimeType,
        durationSeconds: rendered.actualDurationSeconds,
        bpm: paramsToRender.tempoBpm,
        exportMode: modeToUse,
        timbre: paramsToRender.synthTimbre,
        byteLength: rendered.byteLength,
        format: rendered.format,
        fileExtension: rendered.fileExtension,
        savingsPercent: rendered.savingsPercent,
        synthParams: { ...paramsToRender },
        cachedInDb: true,
        createdAt: new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      onTrackGenerated(newTrack, rendered.audioBuffer, rendered.blob);
      setCreatedNotice(
        `Música "${finalTitle}" criada e tocando (${rendered.fileExtension.toUpperCase()}${rendered.savingsPercent > 0 ? `, -${rendered.savingsPercent}% peso` : ""}).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível renderizar e exportar o áudio neste navegador."
      );
    } finally {
      if (hardTimeoutId !== undefined) clearTimeout(hardTimeoutId);
      setIsRendering(false);
      setRenderStatus(null);
    }
  };

  const handleCreateFromPrompt = async (promptOverride?: string) => {
    const sourceText = (promptOverride ?? creativePrompt).trim();
    if (!sourceText || isRendering) return;

    const result = applyPromptSettingsLocal(sourceText);
    const nextParams: SynthParams = {
      ...synthParams,
      ...result.patch,
    };
    onApplyPresetToSynth(result.patch);
    await renderAndCreateTrack(
      nextParams,
      result.suggestedTitle,
      sourceText,
      result.recommendedMode
    );
  };

  const handleSelectPreset = (presetId: string) => {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setPromptFeedback(null);
    setPromptSource(null);
    setAiError(null);
    setCreatedNotice(null);
    setLastAppliedPrompt("");
    setTrackTitle(found.name);
    setDescription(found.description);
    onApplyPresetToSynth({
      ...found.synthConfig,
      soloedInstruments: [],
      mutedInstruments: [],
    });
    setErrorMessage(null);
  };

  const handleGenerateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRendering) return;

    const trimmedPrompt = creativePrompt.trim();
    if (trimmedPrompt && trimmedPrompt !== lastAppliedPrompt) {
      const result = applyPromptSettingsLocal(trimmedPrompt);
      const nextParams: SynthParams = {
        ...synthParams,
        ...result.patch,
      };
      onApplyPresetToSynth(result.patch);
      await renderAndCreateTrack(
        nextParams,
        result.suggestedTitle,
        trimmedPrompt,
        result.recommendedMode
      );
      return;
    }

    await renderAndCreateTrack(synthParams, trackTitle, description, exportMode);
  };

  const formatLabelUpper =
    exportFormat === "mp3"
      ? "MP3"
      : exportFormat === "flac"
        ? "FLAC"
        : exportFormat === "opus-webm"
          ? "Opus"
          : "WAV";

  return (
    <section
      id="gerador-tema"
      className="rounded-xl border border-white/10 bg-[#0E131E] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-wider text-amber-400">
            Estúdio de Criação Musical
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 text-balance">
            Crie Sua Música em 3 Passos Simples
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Descreva o som que você imagina ou escolha um estilo pronto, ajuste
            instrumentos reais (piano, violino, violão, guitarra, flauta e
            bateria) e exporte em MP3, FLAC, Opus ou WAV — com faixas separadas
            em ZIP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Formato da música"
            className="inline-flex items-center p-1 rounded-lg bg-[#07090E] border border-white/10"
          >
            <button
              type="button"
              onClick={() => setExportMode("seamless-loop")}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                exportMode === "seamless-loop"
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Loop Contínuo
            </button>
            <button
              type="button"
              onClick={() => setExportMode("cinematic")}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                exportMode === "cinematic"
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Com Começo e Fim
            </button>
          </div>

          <div
            role="group"
            aria-label="Selecionar duração aproximada"
            className="inline-flex items-center p-1 rounded-lg bg-[#07090E] border border-white/10"
          >
            {([15, 30, 60] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setDurationSeconds(sec)}
                className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  durationSeconds === sec
                    ? "bg-white/15 text-slate-50 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                ~{sec}s
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Prompt Input with AI + Local Engine */}
      <div className="rounded-xl border border-amber-500/35 bg-[#07090E]/90 p-5 space-y-4">
        <div className="space-y-1">
          <label
            htmlFor="creative-music-prompt"
            className="flex items-center gap-2 text-sm font-semibold text-slate-100"
          >
            <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Descreva Como Você Quer Sua Música</span>
          </label>
          <p className="text-xs text-slate-400 leading-relaxed">
            Escreva qualquer gênero, emoção ou instrumento.{" "}
            <span className="text-amber-300 font-medium">Criar Música Agora</span>{" "}
            gera e salva sua faixa localmente sem limites de acesso; use{" "}
            <span className="text-sky-300 font-medium">Interpretar com IA</span>{" "}
            se quiser sugestões automáticas de arranjo antes de gerar.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-3 items-stretch">
          <textarea
            id="creative-music-prompt"
            rows={2}
            value={creativePrompt}
            onChange={(e) => setCreativePrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleCreateFromPrompt();
              }
            }}
            placeholder="Ex.: Quero uma música animada e metálica com sons frenéticos..."
            className="flex-1 rounded-lg bg-[#0E131E] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 leading-relaxed resize-none"
          />

          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <button
              type="button"
              disabled={!creativePrompt.trim() || isInterpretingAI || isRendering}
              onClick={() => void handleInterpretWithAI()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-sky-400/45 bg-sky-500/15 text-sky-200 text-xs sm:text-sm font-medium hover:bg-sky-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isInterpretingAI ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Interpretando...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-sky-300" />
                  <span>Interpretar com IA</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!creativePrompt.trim() || isRendering}
              onClick={() => handleApplyCreativePromptLocal()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 bg-[#0E131E] text-slate-100 text-xs sm:text-sm font-medium hover:border-amber-400/60 hover:text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current text-amber-400" />
              <span>Aplicar (Local)</span>
            </button>

            <button
              type="button"
              disabled={!creativePrompt.trim() || isRendering}
              onClick={() => void handleCreateFromPrompt()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isRendering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{renderStatus || "Criando..."}</span>
                </>
              ) : (
                <>
                  <Music2 className="w-4 h-4" />
                  <span>Criar Música Agora</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs text-slate-400">
            Ou clique em uma ideia pronta para testar na hora:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {QUICK_PROMPT_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setCreativePrompt(example);
                  handleApplyCreativePromptLocal(example);
                }}
                className="text-left px-3 py-2 rounded-lg border border-white/10 bg-[#0E131E]/80 hover:border-amber-400/50 hover:text-amber-200 text-xs text-slate-300 transition-colors leading-snug"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {aiError && (
          <div
            role="alert"
            className="rounded-lg border border-amber-400/45 bg-amber-950/30 px-4 py-3 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <span className="leading-relaxed">{aiError}</span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isRendering || !creativePrompt.trim()}
                onClick={() => void handleCreateFromPrompt()}
                className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Criar Música Agora (Sem Limite)
              </button>
              <button
                type="button"
                disabled={isInterpretingAI || isRendering || !creativePrompt.trim()}
                onClick={() => void handleInterpretWithAI()}
                className="px-3 py-1.5 rounded-md border border-sky-400/40 bg-sky-500/15 text-sky-200 font-medium hover:bg-sky-500/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isInterpretingAI ? "Tentando..." : "Tentar IA Novamente"}
              </button>
            </div>
          </div>
        )}

        {promptFeedback && (
          <div className="rounded-lg border border-sky-400/30 bg-sky-950/25 px-3.5 py-2.5 text-xs text-sky-200 leading-relaxed space-y-1">
            <div>
              <span className="font-semibold text-sky-300">
                {promptSource === "ai"
                  ? "Arranjo gerado pela IA: "
                  : "Ajustado no motor local: "}
              </span>
              <span>{promptFeedback.join(" · ")}</span>
            </div>
            {createdNotice && (
              <div className="text-emerald-300 font-medium">
                {createdNotice}{" "}
                <a
                  href="#galeria-sonora"
                  className="underline underline-offset-2 text-emerald-200 hover:text-white ml-1"
                >
                  Ver na Galeria
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3-Step Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg border border-amber-500/30 bg-[#07090E]/80 p-4 space-y-1">
          <div className="text-xs font-mono text-amber-400">PASSO 1</div>
          <div className="text-sm font-semibold text-slate-100">
            Descreva ou escolha um clima
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Digite sua ideia na caixa acima ou clique em um dos 4 estilos
            prontos abaixo.
          </p>
        </div>

        <button
          type="button"
          onClick={onJumpToSynth}
          className="text-left rounded-lg border border-white/10 hover:border-sky-400/50 bg-[#07090E]/80 p-4 space-y-1 transition-colors"
        >
          <div className="text-xs font-mono text-sky-400">PASSO 2</div>
          <div className="text-sm font-semibold text-slate-100 flex items-center justify-between gap-2">
            <span>Ajuste instrumentos e escalas</span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Ligue instrumentos, escolha entre 8 escalas harmônicas e controle a
            densidade das notas.
          </p>
        </button>

        <div className="rounded-lg border border-white/10 bg-[#07090E]/80 p-4 space-y-1">
          <div className="text-xs font-mono text-slate-300">PASSO 3</div>
          <div className="text-sm font-semibold text-slate-100">
            Exporte e baixe em MP3 ou Stems
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Salve sua música completa em MP3, FLAC, Opus ou WAV e baixe os
            instrumentos separados em ZIP.
          </p>
        </div>
      </div>

      {/* Presets Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-300">
            Passo 1 · Escolha o estilo inicial da música
          </div>
          <button
            type="button"
            onClick={onToggleSynthPlay}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {isSynthActiveAndPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current text-amber-400" />
                <span>Pausar Prévia</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current text-amber-400" />
                <span>Ouvir Prévia Agora</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {THEME_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`text-left p-4 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  active
                    ? "bg-[#131A29] border-amber-500/70"
                    : "bg-[#07090E]/60 border-white/10 hover:border-white/25"
                }`}
              >
                <div className="text-sm font-semibold text-slate-100">
                  {preset.name}
                </div>
                <div className="text-xs text-amber-400/90 mt-1">
                  {PRESET_MOOD_HINTS[preset.id] ?? preset.subtitle}
                </div>
                <div className="text-xs text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                  {preset.synthCharacter}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Export Form */}
      <form
        onSubmit={handleGenerateTrack}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="studio-track-title"
                className="block text-xs font-medium text-slate-300"
              >
                Nome da Sua Música
              </label>
              <input
                id="studio-track-title"
                type="text"
                value={trackTitle}
                onChange={(e) => setTrackTitle(e.target.value)}
                placeholder="Ex.: Minha Música Original"
                className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="studio-track-notes"
                className="block text-xs font-medium text-slate-300"
              >
                Anotações da Faixa (opcional)
              </label>
              <input
                id="studio-track-notes"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Observações salvas com a faixa..."
                className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#07090E]/70 px-4 py-3.5 text-xs text-slate-300 space-y-3">
            <div className="space-y-1">
              <div>
                <span className="text-slate-400">
                  Instrumentos ligados agora:{" "}
                </span>
                <span className="text-amber-300 font-medium">
                  {activeInstruments.length > 0
                    ? activeInstruments.join(" · ")
                    : "Apenas base atmosférica"}
                </span>
              </div>
              <div className="text-slate-400">
                Ritmo ativo:{" "}
                <span className="text-sky-300 font-medium">
                  {activeRhythmLabel}
                </span>{" "}
                · Estrutura:{" "}
                <span className="text-amber-300 font-medium">
                  {activeStructureLabel}
                </span>{" "}
                · Formato:{" "}
                {exportMode === "seamless-loop"
                  ? "Loop contínuo sem cortes"
                  : "Faixa com introdução, desenvolvimento e final"}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="text-slate-300 font-medium">
                Estrutura da Música (Evolução das Seções)
              </div>
              <div
                role="group"
                aria-label="Estrutura de evolução da música"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {ARRANGEMENT_STRUCTURES.map((structure) => {
                  const active =
                    (synthParams.arrangementStructure ?? "crescendo") ===
                    structure.id;
                  return (
                    <button
                      key={structure.id}
                      type="button"
                      onClick={() =>
                        onApplyPresetToSynth({
                          arrangementStructure: structure.id,
                        })
                      }
                      className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-sky-400/75 text-slate-100"
                          : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                      }`}
                    >
                      <div className="font-semibold text-xs">
                        {structure.name}
                      </div>
                      <div className="text-[11px] opacity-85">
                        {structure.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">
                  Formato do Arquivo de Áudio
                </span>
                <span className="text-[11px] text-emerald-300 font-mono">
                  {exportFormat === "mp3"
                    ? "Universal (MP3 192 kbps) · Funciona em qualquer aparelho"
                    : exportFormat === "flac"
                      ? "0% perda de qualidade · ~50–75% mais leve"
                      : exportFormat === "opus-webm"
                        ? "Qualidade estúdio 192 kbps · ~86% mais leve"
                        : "PCM 16-bit normalizado (-0.5 dBFS) + dither"}
                </span>
              </div>
              <div
                role="group"
                aria-label="Formato e compressão do arquivo de áudio"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2"
              >
                <button
                  type="button"
                  onClick={() => setExportFormat("mp3")}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                    exportFormat === "mp3"
                      ? "bg-[#131A29] border-amber-400/75 text-slate-100"
                      : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                  }`}
                >
                  <div className="font-semibold text-xs">MP3 Universal</div>
                  <div className="text-[11px] opacity-85">
                    192 kbps leve (.mp3)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("flac")}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                    exportFormat === "flac"
                      ? "bg-[#131A29] border-amber-400/75 text-slate-100"
                      : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                  }`}
                >
                  <div className="font-semibold text-xs">
                    FLAC Sem Perdas
                  </div>
                  <div className="text-[11px] opacity-85">
                    Fidelidade máxima (.flac)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("opus-webm")}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                    exportFormat === "opus-webm"
                      ? "bg-[#131A29] border-sky-400/75 text-slate-100"
                      : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                  }`}
                >
                  <div className="font-semibold text-xs">
                    Opus Ultra Leve
                  </div>
                  <div className="text-[11px] opacity-85">
                    Até 88% menor (.webm)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("wav")}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                    exportFormat === "wav"
                      ? "bg-[#131A29] border-white/40 text-slate-100"
                      : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                  }`}
                >
                  <div className="font-semibold text-xs">
                    WAV Clássico
                  </div>
                  <div className="text-[11px] opacity-85">
                    Sem compressão (.wav)
                  </div>
                </button>
              </div>
            </div>
          </div>

          {createdNotice && !promptFeedback && (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <span>{createdNotice}</span>
              <a
                href="#galeria-sonora"
                className="underline underline-offset-2 text-emerald-100 hover:text-white whitespace-nowrap shrink-0"
              >
                Ver na Galeria
              </a>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <button
              type="button"
              onClick={onJumpToSynth}
              className="text-xs text-sky-400 hover:text-sky-300 underline-offset-4 hover:underline transition-colors"
            >
              Ajustar instrumentos e escalas no Passo 2
            </button>

            <button
              type="submit"
              disabled={isRendering}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isRendering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{renderStatus || "Criando Música..."}</span>
                </>
              ) : (
                <>
                  <Music2 className="w-4 h-4" />
                  <span>
                    Passo 3 · Criar e Salvar Música ({formatLabelUpper})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-lg border border-white/10 bg-[#07090E] p-4 space-y-3">
          <div className="aspect-square w-full overflow-hidden rounded-md bg-[#131A29] border border-white/10 relative">
            {!coverImgFailed ? (
              <img
                src={STUDIO_ALBUM_COVER}
                alt="Capa de álbum do estúdio musical"
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setCoverImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <Disc3 className="w-10 h-10 text-amber-400" />
                <span className="text-xs font-display tracking-widest">
                  ESTÚDIO MUSICAL
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Suas músicas criadas ficam salvas em cache local para tocar
            instantaneamente mesmo após atualizar a página.
          </p>
        </div>
      </form>
    </section>
  );
});
