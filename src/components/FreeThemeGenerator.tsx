import { memo, useEffect, useState } from "react";
import {
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  SlidersHorizontal,
  Wand2,
} from "lucide-react";
import { interpretMusicPrompt } from "../audio/promptToMusic";
import {
  isInstrumentAudible,
  renderSynthTrackWav,
} from "../audio/solarisSynthEngine";
import {
  ARRANGEMENT_STRUCTURES,
  RHYTHM_STYLES,
  SOLARIS_ALBUM_COVER,
  STUDIO_FINISHES,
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
  "aurora-solar": "Clima equilibrado e envolvente · Bom para começar",
  "deriva-nebular": "Clima sonhador e profundo · Violino em destaque",
  "ignicao-orbital": "Clima épico e emocionante · Bateria e piano fortes",
  "silencio-de-eter": "Clima calmo e relaxante · Piano e violão suaves",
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
  onTrackGenerated: (track: GeneratedTrack, audioBuffer?: AudioBuffer) => void;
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
  const [createdNotice, setCreatedNotice] = useState<string | null>(null);
  const [trackTitle, setTrackTitle] = useState<string>(
    "Solaris — Aurora Solar"
  );
  const [description, setDescription] = useState<string>(
    THEME_PRESETS[0].description
  );
  const [durationSeconds, setDurationSeconds] = useState<15 | 30 | 60>(30);
  const [exportMode, setExportMode] = useState<ExportMode>("seamless-loop");
  const [exportFormat, setExportFormat] = useState<AudioExportFormat>("flac");
  const [isRendering, setIsRendering] = useState<boolean>(false);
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

  const applyPromptSettings = (promptText: string) => {
    const result = interpretMusicPrompt(promptText, synthParams.melodySeed);
    setSelectedPresetId("");
    setLastAppliedPrompt(promptText);
    setTrackTitle(result.suggestedTitle);
    setDescription(promptText);
    setExportMode(result.recommendedMode);
    setPromptFeedback(result.appliedSummary);
    setErrorMessage(null);
    return result;
  };

  const handleApplyCreativePrompt = (promptOverride?: string) => {
    const sourceText = (promptOverride ?? creativePrompt).trim();
    if (!sourceText) return;
    const result = applyPromptSettings(sourceText);
    setCreatedNotice(null);
    onApplyPromptAndPlay(result.patch);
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
    setErrorMessage(null);

    // Yield a frame so the loading state paints instantaneously on click
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    try {
      const rendered = await renderSynthTrackWav(
        paramsToRender,
        durationSeconds,
        modeToUse,
        exportFormat
      );

      const finalTitle = titleToUse.trim() || "Tema Solaris";
      const newTrack: GeneratedTrack = {
        id: `solaris-track-${Date.now()}`,
        title: finalTitle,
        engineLabel: rendered.engineLabel,
        description:
          descriptionToUse.trim() || "Tema espacial gerado localmente.",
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
        createdAt: new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      onTrackGenerated(newTrack, rendered.audioBuffer);
      setCreatedNotice(
        `Música "${finalTitle}" criada e tocando (${rendered.fileExtension.toUpperCase()}${rendered.savingsPercent > 0 ? `, -${rendered.savingsPercent}% peso` : ""}).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível otimizar e renderizar o áudio neste navegador."
      );
    } finally {
      setIsRendering(false);
    }
  };

  const handleCreateFromPrompt = async (promptOverride?: string) => {
    const sourceText = (promptOverride ?? creativePrompt).trim();
    if (!sourceText || isRendering) return;

    const result = applyPromptSettings(sourceText);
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
    setCreatedNotice(null);
    setLastAppliedPrompt("");
    setTrackTitle(`Solaris — ${found.name}`);
    setDescription(found.description);
    onApplyPresetToSynth({
      ...found.synthConfig,
      soloedInstruments: [],
      mutedInstruments: [],
    });
    setErrorMessage(null);
  };

  const handleGenerateWav = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRendering) return;

    const trimmedPrompt = creativePrompt.trim();
    if (trimmedPrompt && trimmedPrompt !== lastAppliedPrompt) {
      const result = applyPromptSettings(trimmedPrompt);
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

  return (
    <section
      id="gerador-tema"
      className="rounded-xl border border-white/10 bg-[#0E131E] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-wider text-amber-400">
            Criador Guiado de Trilha Sonora (Gratuito)
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 text-balance">
            Como Criar Sua Música em 3 Passos Simples
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Você não precisa saber teoria musical. Escolha um clima abaixo, ligue
            ou desligue instrumentos como piano, violino, violão, guitarra e
            bateria, e gere sua música pronta para baixar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Export Mode segmented selector */}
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
              Loop Sem Fim (Menu)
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

          {/* Duration segmented selector */}
          <div
            role="group"
            aria-label="Selecionar duração aproximada"
            className="inline-flex items-center p-1 rounded-lg bg-[#07090E] border border-white/10"
          >
            <button
              type="button"
              onClick={() => setDurationSeconds(15)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                durationSeconds === 15
                  ? "bg-white/15 text-slate-50 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              ~15s
            </button>
            <button
              type="button"
              onClick={() => setDurationSeconds(30)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                durationSeconds === 30
                  ? "bg-white/15 text-slate-50 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              ~30s
            </button>
            <button
              type="button"
              onClick={() => setDurationSeconds(60)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                durationSeconds === 60
                  ? "bg-white/15 text-slate-50 font-semibold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              ~60s
            </button>
          </div>
        </div>
      </div>

      {/* Natural-Language Music Prompt Box (100% Free Client-Side) */}
      <div className="rounded-xl border border-amber-500/35 bg-[#07090E]/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <label
              htmlFor="solaris-creative-prompt"
              className="flex items-center gap-2 text-sm font-semibold text-slate-100"
            >
              <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Descreva Como Você Quer que a Música Seja Criada</span>
            </label>
            <p className="text-xs text-slate-400 leading-relaxed">
              Escreva com suas palavras o estilo, sensação, velocidade ou
              instrumentos que imagina. O sintetizador monta tudo na hora para
              você ouvir grátis.
            </p>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-3 items-stretch">
          <textarea
            id="solaris-creative-prompt"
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
              disabled={!creativePrompt.trim()}
              onClick={() => handleApplyCreativePrompt()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 bg-[#0E131E] text-slate-100 text-xs sm:text-sm font-medium hover:border-amber-400/60 hover:text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current text-amber-400" />
              <span>Aplicar e Ouvir</span>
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
                  <span>Criando...</span>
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
                  handleApplyCreativePrompt(example);
                }}
                className="text-left px-3 py-2 rounded-lg border border-white/10 bg-[#0E131E]/80 hover:border-amber-400/50 hover:text-amber-200 text-xs text-slate-300 transition-colors leading-snug"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {promptFeedback && (
          <div className="rounded-lg border border-sky-400/30 bg-sky-950/25 px-3.5 py-2.5 text-xs text-sky-200 leading-relaxed space-y-1">
            <div>
              <span className="font-semibold text-sky-300">
                Ajustado para sua ideia:{" "}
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
                  Ver na Galeria Sonora
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3-Step Visual Roadmap for Beginners */}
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
            <span>Escolha os instrumentos</span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Ligue ou desligue piano, violino, violão, guitarra e bateria logo
            abaixo.
          </p>
        </button>

        <div className="rounded-lg border border-white/10 bg-[#07090E]/80 p-4 space-y-1">
          <div className="text-xs font-mono text-slate-300">PASSO 3</div>
          <div className="text-sm font-semibold text-slate-100">
            Crie e baixe sua música
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Dê um nome e clique em Criar Música Otimizada para ouvir e baixar em
            FLAC, Opus ou WAV.
          </p>
        </div>
      </div>

      {/* Step 1: Presets grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-300">
            Passo 1 · Escolha o clima inicial da música (depois você pode mudar
            os instrumentos)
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

      {/* Step 3: Generation form */}
      <form
        onSubmit={handleGenerateWav}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="solaris-track-title"
              className="block text-xs font-medium text-slate-300"
            >
              Nome da Sua Música
            </label>
            <input
              id="solaris-track-title"
              type="text"
              value={trackTitle}
              onChange={(e) => setTrackTitle(e.target.value)}
              placeholder="Ex.: Minha Música Espacial"
              className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="solaris-track-notes"
              className="block text-xs font-medium text-slate-300"
            >
              Anotações da Faixa (opcional)
            </label>
            <textarea
              id="solaris-track-notes"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Observações salvas com a faixa na Galeria Sonora..."
              className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 leading-relaxed"
            />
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
                    : "Apenas ambiência espacial"}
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
                  ? "Repete sem cortes quando acabar (ideal para tela inicial)"
                  : "Começa suave, cresce no meio e termina devagar"}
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
              <div className="text-slate-300 font-medium">
                Acabamento Sonoro (Estúdio em 1 Clique)
              </div>
              <div
                role="group"
                aria-label="Acabamento sonoro da masterização"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {STUDIO_FINISHES.map((finish) => {
                  const active = synthParams.studioFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() =>
                        onApplyPresetToSynth({ studioFinish: finish.id })
                      }
                      className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#131A29] border-amber-400/75 text-slate-100"
                          : "bg-[#0E131E]/70 border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200"
                      }`}
                    >
                      <div className="font-semibold text-xs">{finish.name}</div>
                      <div className="text-[11px] opacity-85">
                        {finish.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">
                  Otimização de Tamanho do Arquivo
                </span>
                <span className="text-[11px] text-emerald-300 font-mono">
                  {exportFormat === "flac"
                    ? "0% perda de qualidade · ~50–75% mais leve"
                    : exportFormat === "opus-webm"
                      ? "Qualidade estúdio 192 kbps · ~86% mais leve"
                      : "PCM 16-bit normalizado (-0.5 dBFS) + dither"}
                </span>
              </div>
              <div
                role="group"
                aria-label="Formato e compressão do arquivo de áudio"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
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
                    Mesmo som, metade do peso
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
                Ver na Galeria Sonora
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
              Personalizar instrumentos no Passo 2
            </button>

            <button
              type="submit"
              disabled={isRendering}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isRendering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Criando Música...</span>
                </>
              ) : (
                <>
                  <Music2 className="w-4 h-4" />
                  <span>
                    Passo 3 · Criar Música Otimizada (
                    {exportFormat === "flac"
                      ? "FLAC"
                      : exportFormat === "opus-webm"
                        ? "Opus"
                        : "WAV"}{" "}
                    Grátis)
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
                src={SOLARIS_ALBUM_COVER}
                alt="Arte oficial da trilha sonora de Solaris"
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setCoverImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <Disc3 className="w-10 h-10 text-amber-400" />
                <span className="text-xs font-display tracking-widest">
                  SOLARIS OST
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Tudo acontece grátis no seu navegador. Quando terminar, sua faixa
            aparece na Galeria Sonora com botão de baixar.
          </p>
        </div>
      </form>
    </section>
  );
});
