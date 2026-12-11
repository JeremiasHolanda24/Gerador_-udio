import { memo, useState } from "react";
import {
  ArrowLeft,
  Compass,
  Disc3,
  Pause,
  Play,
  Repeat,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CODEX_ENTRIES,
  EXPEDITION_SECTORS,
  SOLARIS_HERO_IMAGE,
} from "../data/presets";
import { solarisSynth } from "../audio/solarisSynthEngine";
import {
  ActiveThemeSource,
  GameMenuState,
  GeneratedTrack,
} from "../types/solaris";
import { AudioSpectrumCanvas } from "./AudioSpectrumCanvas";

interface SolarisTitleScreenProps {
  menuState: GameMenuState;
  onChangeMenuState: (next: GameMenuState) => void;
  isThemePlaying: boolean;
  onToggleThemePlay: () => void;
  activeSource: ActiveThemeSource;
  activeGeneratedTrack: GeneratedTrack | null;
  onSelectSource: (source: ActiveThemeSource) => void;
  analyser: AnalyserNode | null;
  volume: number;
  onChangeVolume: (val: number) => void;
  isLooping: boolean;
  onToggleLoop: () => void;
  trackCurrentTime: number;
  trackDuration: number;
  onSeekTrack: (seconds: number) => void;
  onJumpToGenerator: () => void;
  onJumpToSynth: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const SolarisTitleScreen = memo(function SolarisTitleScreen({
  menuState,
  onChangeMenuState,
  isThemePlaying,
  onToggleThemePlay,
  activeSource,
  activeGeneratedTrack,
  onSelectSource,
  analyser,
  volume,
  onChangeVolume,
  isLooping,
  onToggleLoop,
  trackCurrentTime,
  trackDuration,
  onSeekTrack,
  onJumpToGenerator,
  onJumpToSynth,
}: SolarisTitleScreenProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [thrusterBoost, setThrusterBoost] = useState(false);
  const [scanPulseCount, setScanPulseCount] = useState(0);
  const [selectedSectorId, setSelectedSectorId] = useState<string>(
    EXPEDITION_SECTORS[0].id
  );

  const activeSector =
    EXPEDITION_SECTORS.find((s) => s.id === selectedSectorId) ??
    EXPEDITION_SECTORS[0];

  const handleMenuClick = (target: GameMenuState) => {
    solarisSynth.playUiChime(target === "PLAYING" ? "launch" : "confirm");
    onChangeMenuState(target);
  };

  const activeTitle =
    activeSource.kind === "track" && activeGeneratedTrack
      ? activeGeneratedTrack.title
      : "Tema Espacial — Sintetizador Solaris";

  const activeEngineLabel =
    activeSource.kind === "track" && activeGeneratedTrack
      ? `${activeGeneratedTrack.engineLabel} · ${activeGeneratedTrack.durationSeconds}s`
      : "Síntese Web Audio em Tempo Real";

  const effectiveDuration =
    trackDuration > 0
      ? trackDuration
      : activeGeneratedTrack?.durationSeconds ?? 0;

  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, (trackCurrentTime / effectiveDuration) * 100)
      : 0;

  return (
    <section
      id="tela-inicial"
      aria-label="Tela inicial do jogo Solaris"
      className="relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#07090E]"
    >
      <div className="relative min-h-[600px] lg:min-h-[640px] flex flex-col justify-between">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_72%_45%,rgba(245,158,11,0.22),rgba(14,19,30,0.92)_48%,#07090E_82%)]"
        />
        {!heroImgFailed && (
          <img
            src={SOLARIS_HERO_IMAGE}
            alt="Horizonte estelar de Solaris com eclipse dourado e estação orbital"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setHeroImgFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ${
              thrusterBoost ? "scale-105" : "scale-100"
            }`}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#07090E]/95 via-[#07090E]/68 to-[#07090E]/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-transparent to-[#07090E]/55"
        />

        {/* Top subtle game context line */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 pt-6 sm:px-10 sm:pt-8">
          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
            <span>ÓRBITA SOLARIS</span>
            <span aria-hidden="true">·</span>
            <span>{activeSector.coordinates}</span>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-300">
            <button
              type="button"
              onClick={onJumpToGenerator}
              className="hover:text-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded px-1.5 py-1 whitespace-nowrap shrink-0"
            >
              Gerar faixa WAV
            </button>
            <button
              type="button"
              onClick={onJumpToSynth}
              className="hover:text-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded px-1.5 py-1 whitespace-nowrap shrink-0"
            >
              Ajustar sintetizador
            </button>
          </div>
        </div>

        {/* Center interactive game menu / sub-state */}
        <div className="relative z-10 flex-1 flex items-center px-6 py-10 sm:px-10">
          {menuState === "TITLE_MENU" && (
            <div className="max-w-xl w-full space-y-8">
              <div className="space-y-3">
                <p className="text-xs font-mono tracking-[0.26em] uppercase text-amber-400/90">
                  Expedição Sideral
                </p>
                <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-[0.14em] text-slate-50 text-balance">
                  SOLARIS
                </h1>
                <p className="text-base sm:text-lg text-slate-300 max-w-md leading-relaxed">
                  Ecos da Órbita Primordial. Ative a trilha sonora espacial para
                  sentir a atmosfera da tela inicial ou gere novas versões em
                  WAV gratuitamente abaixo.
                </p>
              </div>

              <nav
                aria-label="Menu principal do jogo"
                className="flex flex-col items-start gap-2 max-w-xs"
              >
                <button
                  type="button"
                  onMouseEnter={() => solarisSynth.playUiChime("hover")}
                  onClick={() => handleMenuClick("PLAYING")}
                  className="group w-full flex items-center justify-between px-5 py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap"
                >
                  <span>Novo Jogo</span>
                  <Play className="w-4 h-4 fill-current transition-transform group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onMouseEnter={() => solarisSynth.playUiChime("hover")}
                  onClick={() => handleMenuClick("CONTINUE_EXPEDITION")}
                  className="w-full flex items-center justify-between px-5 py-2.5 rounded-lg bg-[#0E131E]/85 border border-white/10 text-slate-100 text-sm font-medium hover:border-amber-400/50 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap"
                >
                  <span>Continuar Expedição</span>
                  <Compass className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onMouseEnter={() => solarisSynth.playUiChime("hover")}
                  onClick={() => handleMenuClick("CODEX")}
                  className="w-full flex items-center justify-between px-5 py-2.5 rounded-lg bg-[#0E131E]/85 border border-white/10 text-slate-100 text-sm font-medium hover:border-amber-400/50 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap"
                >
                  <span>Codex Orbital</span>
                  <Disc3 className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onMouseEnter={() => solarisSynth.playUiChime("hover")}
                  onClick={() => handleMenuClick("AUDIO_SETTINGS")}
                  className="w-full flex items-center justify-between px-5 py-2.5 rounded-lg bg-[#0E131E]/85 border border-white/10 text-slate-100 text-sm font-medium hover:border-amber-400/50 hover:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap"
                >
                  <span>Configurações de Áudio</span>
                  <SlidersHorizontal className="w-4 h-4 text-slate-400" />
                </button>
              </nav>
            </div>
          )}

          {menuState === "PLAYING" && (
            <div className="max-w-2xl w-full rounded-xl bg-[#0E131E]/90 border border-white/10 p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider text-amber-400">
                    Prólogo Orbital · {activeSector.name}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 mt-1">
                    Aproximação da Corona Solar
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleMenuClick("TITLE_MENU")}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar ao Menu</span>
                </button>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {activeSector.description} Os sensores acústicos traduzem a
                radiação eletromagnética em ondas harmônicas contínuas.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Altitude</div>
                  <div className="text-lg font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                    {thrusterBoost ? "412.8 km" : "485.0 km"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Velocidade</div>
                  <div className="text-lg font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                    {thrusterBoost ? "11.42 km/s" : "7.64 km/s"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Varreduras</div>
                  <div className="text-lg font-mono tabular-nums font-semibold text-sky-400 mt-0.5">
                    {scanPulseCount} ecos
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Integridade</div>
                  <div className="text-lg font-mono tabular-nums font-semibold text-amber-400 mt-0.5">
                    {activeSector.integrity}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    solarisSynth.playUiChime("launch");
                    setThrusterBoost((prev) => !prev);
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    thrusterBoost
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/10 text-slate-100 hover:bg-white/15"
                  }`}
                >
                  {thrusterBoost
                    ? "Estabilizar Propulsores"
                    : "Ativar Impulso Orbital"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    solarisSynth.playUiChime("confirm");
                    setScanPulseCount((c) => c + 1);
                  }}
                  className="px-4 py-2 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  Emitir Pulso de Sonar
                </button>
              </div>
            </div>
          )}

          {menuState === "CONTINUE_EXPEDITION" && (
            <div className="max-w-2xl w-full rounded-xl bg-[#0E131E]/90 border border-white/10 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-slate-50">
                  Setores de Expedição Salvos
                </h2>
                <button
                  type="button"
                  onClick={() => handleMenuClick("TITLE_MENU")}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-amber-400/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              </div>

              <div className="divide-y divide-white/10">
                {EXPEDITION_SECTORS.map((sector) => (
                  <div
                    key={sector.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                        <span>{sector.name}</span>
                        <span className="text-xs font-mono font-normal text-slate-400 tabular-nums">
                          · {sector.elapsed} · {sector.integrity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {sector.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSectorId(sector.id);
                        handleMenuClick("PLAYING");
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      Retomar Setor
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {menuState === "CODEX" && (
            <div className="max-w-2xl w-full rounded-xl bg-[#0E131E]/90 border border-white/10 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-slate-50">
                  Codex Orbital de Solaris
                </h2>
                <button
                  type="button"
                  onClick={() => handleMenuClick("TITLE_MENU")}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-amber-400/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              </div>

              <div className="divide-y divide-white/10">
                {CODEX_ENTRIES.map((entry) => (
                  <div key={entry.index} className="py-3.5 space-y-1.5">
                    <h3 className="text-sm font-semibold text-amber-400">
                      {entry.index}. {entry.title}
                    </h3>
                    <p className="text-xs text-slate-400">{entry.summary}</p>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      {entry.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {menuState === "AUDIO_SETTINGS" && (
            <div className="max-w-xl w-full rounded-xl bg-[#0E131E]/90 border border-white/10 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-slate-50">
                  Configurações de Áudio da Tela Inicial
                </h2>
                <button
                  type="button"
                  onClick={() => handleMenuClick("TITLE_MENU")}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:border-amber-400/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs text-slate-400">
                    Fonte sonora da tela inicial
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectSource({ kind: "synth" })}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeSource.kind === "synth"
                          ? "bg-amber-500 text-slate-950 border-amber-500"
                          : "bg-white/5 text-slate-200 border-white/10 hover:border-white/25"
                      }`}
                    >
                      Sintetizador Espacial Web Audio
                    </button>
                    {activeGeneratedTrack && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectSource({
                            kind: "track",
                            trackId: activeGeneratedTrack.id,
                          })
                        }
                        className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          activeSource.kind === "track"
                            ? "bg-amber-500 text-slate-950 border-amber-500"
                            : "bg-white/5 text-slate-200 border-white/10 hover:border-white/25"
                        }`}
                      >
                        Faixa WAV: {activeGeneratedTrack.title}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Volume Principal</span>
                    <span className="font-mono tabular-nums text-amber-400">
                      {Math.round(volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(e) => onChangeVolume(Number(e.target.value))}
                    className="w-full solaris-slider"
                    aria-label="Volume principal da trilha"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs text-slate-300">
                    Reprodução contínua em loop
                  </span>
                  <button
                    type="button"
                    onClick={onToggleLoop}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      isLooping
                        ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
                        : "bg-white/5 text-slate-300 border-white/10"
                    }`}
                  >
                    {isLooping ? "Loop Ativado" : "Loop Desativado"}
                  </button>
                </div>

                <p className="text-xs text-slate-400 pt-1">
                  O som pausa automaticamente quando você troca de aba ou sai
                  desta tela.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom docked Soundtrack Player Bar with seekable timeline */}
        <div className="relative z-10 border-t border-white/10 bg-[#07090E]/95 px-6 py-4 sm:px-10 space-y-3">
          {activeSource.kind === "track" && activeGeneratedTrack && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>{formatTime(trackCurrentTime)}</span>
                <span>
                  {activeGeneratedTrack.exportMode === "cinematic"
                    ? "Intro · Desenvolvimento · Clímax · Repouso"
                    : "Loop Contínuo Alinhado ao Compasso"}
                </span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
              <div className="relative flex items-center">
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-75"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, effectiveDuration)}
                  step={0.1}
                  value={Math.min(trackCurrentTime, effectiveDuration || 1)}
                  onChange={(e) => onSeekTrack(Number(e.target.value))}
                  aria-label="Linha do tempo da faixa"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
            <div className="flex items-center gap-4 min-w-0 lg:w-80 shrink-0">
              <button
                type="button"
                onClick={onToggleThemePlay}
                aria-label={
                  isThemePlaying
                    ? "Pausar música tema de Solaris"
                    : "Tocar música tema de Solaris"
                }
                className="flex items-center justify-center w-11 h-11 rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                {isThemePlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current translate-x-0.5" />
                )}
              </button>

              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 truncate">
                  {activeTitle}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  <span>{isThemePlaying ? "Tocando agora" : "Em pausa"}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono">{activeEngineLabel}</span>
                </div>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <AudioSpectrumCanvas
                analyser={analyser}
                isPlaying={isThemePlaying}
                height={38}
              />
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={onToggleLoop}
                title="Alternar repetição contínua"
                aria-label="Alternar repetição contínua"
                className={`p-2 rounded-lg border transition-colors ${
                  isLooping
                    ? "border-amber-400/50 text-amber-400 bg-amber-500/10"
                    : "border-white/10 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 w-32">
                <button
                  type="button"
                  onClick={() => onChangeVolume(volume > 0 ? 0 : 0.75)}
                  aria-label={volume === 0 ? "Ativar som" : "Silenciar"}
                  className="text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Controle de volume"
                  className="w-full solaris-slider"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
