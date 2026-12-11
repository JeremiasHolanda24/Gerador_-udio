import { useCallback, useEffect, useRef, useState } from "react";
import {
  packageRenderedTrackBuffer,
  renderSynthTrackBuffer,
  sanitizeEngineParams,
  solarisSynth,
} from "./audio/solarisSynthEngine";
import {
  FreeThemeGenerator,
  RemixDraftSeed,
} from "./components/FreeThemeGenerator";
import { SolarisTitleScreen } from "./components/SolarisTitleScreen";
import { SoundtrackGallery } from "./components/SoundtrackGallery";
import { SynthConsole } from "./components/SynthConsole";
import { DEFAULT_SYNTH_PARAMS } from "./data/presets";
import {
  ActiveThemeSource,
  AudioExportFormat,
  GameMenuState,
  GeneratedTrack,
  PreviewInstrumentId,
  SynthParams,
} from "./types/solaris";

const TRACKS_STORAGE_KEY = "solaris_saved_tracks_v1";

function inferLegacyFormat(
  format?: unknown,
  fileExtension?: unknown,
  mimeType?: unknown
): AudioExportFormat {
  if (format === "flac" || format === "opus-webm" || format === "wav") {
    return format;
  }
  if (fileExtension === "wav" || mimeType === "audio/wav") return "wav";
  if (fileExtension === "webm" || mimeType === "audio/webm") return "opus-webm";
  return "flac";
}

function parseFiniteNumber(value: unknown, fallback: number): number {
  const num =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) ? num : fallback;
}

function loadSavedTracksFromStorage(): GeneratedTrack[] {
  try {
    const raw = window.localStorage.getItem(TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is GeneratedTrack =>
          Boolean(item) &&
          typeof item === "object" &&
          (typeof (item as GeneratedTrack).id === "string" ||
            typeof (item as GeneratedTrack).id === "number")
      )
      .slice(0, 16)
      .map((t) => {
        const sanitizedParams = sanitizeEngineParams(
          t.synthParams,
          parseFiniteNumber(t.bpm, DEFAULT_SYNTH_PARAMS.tempoBpm),
          t.timbre
        );
        const rawDuration = parseFiniteNumber(t.durationSeconds, 30);
        const safeDuration = Math.min(180, Math.max(4, rawDuration));
        const inferredFormat = inferLegacyFormat(
          t.format,
          t.fileExtension,
          t.mimeType
        );
        return {
          ...t,
          id: String(t.id),
          title:
            typeof t.title === "string" && t.title.trim()
              ? t.title
              : "Tema de Solaris",
          engineLabel:
            typeof t.engineLabel === "string" && t.engineLabel.trim()
              ? t.engineLabel
              : "Loop Perfeito · Áudio Otimizado",
          description: typeof t.description === "string" ? t.description : "",
          createdAt: typeof t.createdAt === "string" ? t.createdAt : "Salvo",
          audioUrl: "",
          durationSeconds: safeDuration,
          bpm: sanitizedParams.tempoBpm,
          timbre: sanitizedParams.synthTimbre,
          exportMode: t.exportMode === "cinematic" ? "cinematic" : "seamless-loop",
          format: inferredFormat,
          byteLength: parseFiniteNumber(t.byteLength, 0),
          synthParams: sanitizedParams,
        };
      });
  } catch {
    return [];
  }
}

export default function App() {
  const [menuState, setMenuState] = useState<GameMenuState>("TITLE_MENU");
  const [tracks, setTracks] = useState<GeneratedTrack[]>(() =>
    loadSavedTracksFromStorage()
  );
  const [loadingTrackId, setLoadingTrackId] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<ActiveThemeSource>({
    kind: "synth",
  });
  const [isThemePlaying, setIsThemePlaying] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(DEFAULT_SYNTH_PARAMS.masterVolume);
  const [synthParams, setSynthParams] = useState<SynthParams>(
    DEFAULT_SYNTH_PARAMS
  );
  const [activeAnalyser, setActiveAnalyser] = useState<AnalyserNode | null>(
    null
  );
  const [trackCurrentTime, setTrackCurrentTime] = useState<number>(0);
  const [trackDuration, setTrackDuration] = useState<number>(0);
  const [remixDraft, setRemixDraft] = useState<RemixDraftSeed | null>(null);

  const trackBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());

  const synthParamsRef = useRef<SynthParams>(synthParams);
  synthParamsRef.current = synthParams;
  const tracksRef = useRef<GeneratedTrack[]>(tracks);
  tracksRef.current = tracks;
  const activeSourceRef = useRef<ActiveThemeSource>(activeSource);
  activeSourceRef.current = activeSource;
  const isThemePlayingRef = useRef<boolean>(isThemePlaying);
  isThemePlayingRef.current = isThemePlaying;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const isLoopingRef = useRef<boolean>(isLooping);
  isLoopingRef.current = isLooping;
  const loadingTrackIdRef = useRef<string | null>(loadingTrackId);
  loadingTrackIdRef.current = loadingTrackId;

  const activeGeneratedTrack =
    activeSource.kind === "track"
      ? tracks.find((t) => t.id === activeSource.trackId) ?? null
      : tracks[0] ?? null;

  useEffect(() => {
    solarisSynth.setTrackVolume(volume);
    solarisSynth.setTrackLoop(isLooping);
  }, [volume, isLooping]);

  useEffect(() => {
    return () => {
      solarisSynth.stop();
      solarisSynth.stopTrackBuffer();
    };
  }, []);

  useEffect(() => {
    try {
      const serializable = tracks.slice(0, 16).map((t) => ({
        ...t,
        audioUrl: "",
      }));
      window.localStorage.setItem(
        TRACKS_STORAGE_KEY,
        JSON.stringify(serializable)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [tracks]);

  const stopAllAudio = useCallback(() => {
    solarisSynth.stopPreview();
    solarisSynth.stop();
    solarisSynth.pauseTrackBuffer();
    setIsThemePlaying(false);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopAllAudio();
      }
    };

    const handleLeaveScreen = () => {
      stopAllAudio();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handleLeaveScreen);
    window.addEventListener("beforeunload", handleLeaveScreen);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handleLeaveScreen);
      window.removeEventListener("beforeunload", handleLeaveScreen);
    };
  }, [stopAllAudio]);

  const playSynthTheme = useCallback(() => {
    solarisSynth.unlockAudio();
    solarisSynth.pauseTrackBuffer();
    solarisSynth.start({
      ...synthParamsRef.current,
      masterVolume: volumeRef.current,
    });
    setActiveSource({ kind: "synth" });
    setActiveAnalyser(solarisSynth.getAnalyser());
    setIsThemePlaying(true);
  }, []);

  const ensureTrackBufferForPlay = useCallback(
    async (
      trackId: string,
      explicitTrack?: GeneratedTrack
    ): Promise<{ track: GeneratedTrack; buffer: AudioBuffer } | null> => {
      const target =
        explicitTrack ?? tracksRef.current.find((t) => t.id === trackId) ?? null;
      if (!target) return null;
      const existingBuffer = trackBuffersRef.current.get(target.id);
      if (existingBuffer) {
        return { track: target, buffer: existingBuffer };
      }
      if (loadingTrackIdRef.current) return null;

      loadingTrackIdRef.current = target.id;
      setLoadingTrackId(target.id);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      try {
        const recipe = sanitizeEngineParams(
          target.synthParams,
          parseFiniteNumber(target.bpm, DEFAULT_SYNTH_PARAMS.tempoBpm),
          target.timbre
        );
        const safeDuration = Math.min(
          180,
          Math.max(4, parseFiniteNumber(target.durationSeconds, 30))
        );
        const desiredFormat = inferLegacyFormat(
          target.format,
          target.fileExtension,
          target.mimeType
        );
        const exportMode =
          target.exportMode === "cinematic" ? "cinematic" : "seamless-loop";

        const rendered = await Promise.race([
          renderSynthTrackBuffer(recipe, safeDuration, exportMode, desiredFormat),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Track render safety timeout")), 15000)
          ),
        ]);

        trackBuffersRef.current.set(target.id, rendered.audioBuffer);

        const updated: GeneratedTrack = {
          ...target,
          synthParams: recipe,
          durationSeconds: rendered.actualDurationSeconds || safeDuration,
        };
        setTracks((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        return { track: updated, buffer: rendered.audioBuffer };
      } catch {
        return null;
      } finally {
        loadingTrackIdRef.current = null;
        setLoadingTrackId(null);
      }
    },
    []
  );

  const ensureTrackAudioReady = useCallback(
    async (
      trackId: string,
      explicitTrack?: GeneratedTrack,
      silentBackground = false
    ): Promise<GeneratedTrack | null> => {
      const target =
        explicitTrack ?? tracksRef.current.find((t) => t.id === trackId) ?? null;
      if (!target) return null;
      if (target.audioUrl && trackBuffersRef.current.has(target.id)) {
        return target;
      }
      if (!silentBackground && loadingTrackIdRef.current) return null;

      if (!silentBackground) {
        loadingTrackIdRef.current = target.id;
        setLoadingTrackId(target.id);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }

      try {
        const recipe = sanitizeEngineParams(
          target.synthParams,
          parseFiniteNumber(target.bpm, DEFAULT_SYNTH_PARAMS.tempoBpm),
          target.timbre
        );
        const safeDuration = Math.min(
          180,
          Math.max(4, parseFiniteNumber(target.durationSeconds, 30))
        );
        const desiredFormat = inferLegacyFormat(
          target.format,
          target.fileExtension,
          target.mimeType
        );
        const exportMode =
          target.exportMode === "cinematic" ? "cinematic" : "seamless-loop";

        let buffer = trackBuffersRef.current.get(target.id) ?? null;
        if (!buffer) {
          const bufRes = await renderSynthTrackBuffer(
            recipe,
            safeDuration,
            exportMode,
            desiredFormat
          );
          buffer = bufRes.audioBuffer;
          trackBuffersRef.current.set(target.id, buffer);
        }

        const packaged = await packageRenderedTrackBuffer(
          buffer,
          exportMode,
          desiredFormat
        );

        const updated: GeneratedTrack = {
          ...target,
          synthParams: recipe,
          audioUrl: packaged.audioUrl,
          mimeType: packaged.mimeType,
          byteLength: packaged.byteLength,
          format: packaged.format,
          fileExtension: packaged.fileExtension,
          savingsPercent: packaged.savingsPercent,
          engineLabel: packaged.engineLabel,
          durationSeconds: packaged.actualDurationSeconds || safeDuration,
        };
        setTracks((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        return updated;
      } catch {
        return null;
      } finally {
        if (!silentBackground) {
          loadingTrackIdRef.current = null;
          setLoadingTrackId(null);
        }
      }
    },
    []
  );

  const playGeneratedTrack = useCallback(
    async (
      trackId: string,
      explicitTrack?: GeneratedTrack,
      options?: { resumeOffset?: boolean }
    ) => {
      // Unlock Web Audio AudioContext synchronously inside user click before any async render
      solarisSynth.unlockAudio();

      const prepared = await ensureTrackBufferForPlay(trackId, explicitTrack);
      if (!prepared) return;

      const { track: ready, buffer } = prepared;

      const startOffset =
        options?.resumeOffset &&
        activeSourceRef.current.kind === "track" &&
        activeSourceRef.current.trackId === ready.id
          ? solarisSynth.getTrackOffsetSeconds()
          : 0;

      solarisSynth.stop();
      setActiveSource({ kind: "track", trackId: ready.id });
      setTrackDuration(buffer.duration);
      setTrackCurrentTime(startOffset);

      solarisSynth.playTrackBuffer(buffer, {
        offsetSeconds: startOffset,
        loop: isLoopingRef.current,
        volume: volumeRef.current,
        onProgress: (currentSec, durationSec) => {
          setTrackCurrentTime(currentSec);
          setTrackDuration(durationSec);
        },
        onEnded: () => {
          setIsThemePlaying(false);
        },
      });

      setActiveAnalyser(solarisSynth.getAnalyser());
      setIsThemePlaying(true);

      // Quietly prepare downloadable audio file in background after playback begins
      if (!ready.audioUrl) {
        void ensureTrackAudioReady(ready.id, ready, true);
      }
    },
    [ensureTrackBufferForPlay, ensureTrackAudioReady]
  );

  const handleToggleThemePlay = useCallback(() => {
    if (isThemePlayingRef.current) {
      stopAllAudio();
      return;
    }

    if (activeSourceRef.current.kind === "track") {
      void playGeneratedTrack(activeSourceRef.current.trackId, undefined, {
        resumeOffset: true,
      });
    } else {
      playSynthTheme();
    }
  }, [stopAllAudio, playGeneratedTrack, playSynthTheme]);

  const handleSelectSource = useCallback(
    (source: ActiveThemeSource) => {
      if (source.kind === "synth") {
        playSynthTheme();
      } else {
        void playGeneratedTrack(source.trackId);
      }
    },
    [playSynthTheme, playGeneratedTrack]
  );

  const handleSeekTrack = useCallback((seconds: number) => {
    solarisSynth.seekTrackBuffer(seconds);
    setTrackCurrentTime(seconds);
  }, []);

  const handleChangeVolume = useCallback((nextVol: number) => {
    volumeRef.current = nextVol;
    setVolume(nextVol);
    setSynthParams((prev) => ({ ...prev, masterVolume: nextVol }));
    solarisSynth.updateParams({ masterVolume: nextVol });
    solarisSynth.setTrackVolume(nextVol);
  }, []);

  const handleChangeSynthParams = useCallback((next: Partial<SynthParams>) => {
    const merged = { ...synthParamsRef.current, ...next };
    synthParamsRef.current = merged;
    setSynthParams(merged);
    solarisSynth.updateParams(next);

    if (activeSourceRef.current.kind === "track" && isThemePlayingRef.current) {
      solarisSynth.pauseTrackBuffer();
      solarisSynth.start({ ...merged, masterVolume: volumeRef.current });
      setActiveSource({ kind: "synth" });
      setActiveAnalyser(solarisSynth.getAnalyser());
      setIsThemePlaying(true);
    }
  }, []);

  const handleApplyPromptAndPlay = useCallback((patch: Partial<SynthParams>) => {
    const merged = {
      ...synthParamsRef.current,
      ...patch,
      masterVolume: volumeRef.current,
    };
    synthParamsRef.current = merged;
    setSynthParams(merged);
    solarisSynth.pauseTrackBuffer();
    solarisSynth.start(merged);
    setActiveSource({ kind: "synth" });
    setActiveAnalyser(solarisSynth.getAnalyser());
    setIsThemePlaying(true);
  }, []);

  const trackDuckTimerRef = useRef<number | null>(null);

  const handleStopPreview = useCallback(() => {
    solarisSynth.stopPreview();
    if (trackDuckTimerRef.current !== null) {
      window.clearTimeout(trackDuckTimerRef.current);
      trackDuckTimerRef.current = null;
    }
    solarisSynth.setTrackVolume(volumeRef.current);
  }, []);

  const handlePreviewInstrument = useCallback((instrument: PreviewInstrumentId) => {
    if (solarisSynth.isTrackPlaying()) {
      solarisSynth.setTrackVolume(volumeRef.current * 0.1);
      if (trackDuckTimerRef.current !== null) {
        window.clearTimeout(trackDuckTimerRef.current);
      }
      trackDuckTimerRef.current = window.setTimeout(() => {
        trackDuckTimerRef.current = null;
        solarisSynth.setTrackVolume(volumeRef.current);
      }, 2350);
    }
    void solarisSynth.previewInstrument(instrument).then(() => {
      const nextAnalyser = solarisSynth.getAnalyser();
      setActiveAnalyser((prev) => (prev === nextAnalyser ? prev : nextAnalyser));
    });
  }, []);

  const handleToggleSynthPlayFromConsole = useCallback(() => {
    if (activeSourceRef.current.kind === "synth" && isThemePlayingRef.current) {
      stopAllAudio();
    } else {
      playSynthTheme();
    }
  }, [stopAllAudio, playSynthTheme]);

  const handleResetSynthParams = useCallback(() => {
    const reset = { ...DEFAULT_SYNTH_PARAMS, masterVolume: volumeRef.current };
    synthParamsRef.current = reset;
    setSynthParams(reset);
    solarisSynth.updateParams(reset);
  }, []);

  const handleTrackGenerated = useCallback(
    (track: GeneratedTrack, audioBuffer?: AudioBuffer) => {
      if (audioBuffer) {
        trackBuffersRef.current.set(track.id, audioBuffer);
      }
      setTracks((prev) => [track, ...prev]);
      void playGeneratedTrack(track.id, track);
    },
    [playGeneratedTrack]
  );

  const handleGalleryPlay = useCallback(
    (trackId: string) => {
      if (
        activeSourceRef.current.kind === "track" &&
        activeSourceRef.current.trackId === trackId &&
        isThemePlayingRef.current
      ) {
        stopAllAudio();
      } else {
        void playGeneratedTrack(trackId);
      }
    },
    [stopAllAudio, playGeneratedTrack]
  );

  const handleSetAsMainTheme = useCallback(
    (trackId: string) => {
      void playGeneratedTrack(trackId);
      document
        .getElementById("tela-inicial")
        ?.scrollIntoView({ behavior: "smooth" });
    },
    [playGeneratedTrack]
  );

  const handleEditTrackInSynth = useCallback((trackId: string) => {
    const target = tracksRef.current.find((t) => t.id === trackId);
    if (!target) return;

    solarisSynth.unlockAudio();
    solarisSynth.pauseTrackBuffer();

    const restoredParams: SynthParams = {
      ...sanitizeEngineParams(
        target.synthParams,
        parseFiniteNumber(target.bpm, DEFAULT_SYNTH_PARAMS.tempoBpm),
        target.timbre
      ),
      masterVolume: volumeRef.current,
    };

    synthParamsRef.current = restoredParams;
    setSynthParams(restoredParams);
    solarisSynth.start(restoredParams);
    setActiveSource({ kind: "synth" });
    setActiveAnalyser(solarisSynth.getAnalyser());
    setIsThemePlaying(true);

    const baseTitle = target.title.replace(/\s*\(Remix\)$/i, "").trim();
    setRemixDraft({
      title: `${baseTitle || "Tema de Solaris"} (Remix)`,
      description: target.description,
      exportMode: target.exportMode === "cinematic" ? "cinematic" : "seamless-loop",
      exportFormat: inferLegacyFormat(
        target.format,
        target.fileExtension,
        target.mimeType
      ),
      sourceTitle: target.title,
      nonce: Date.now(),
    });

    document
      .getElementById("sintetizador")
      ?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const handleDownloadTrack = useCallback(
    async (trackId: string) => {
      const ready = await ensureTrackAudioReady(trackId);
      if (!ready || !ready.audioUrl) return;
      const safeFilename =
        ready.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-|-$/g, "") || "solaris-theme";
      const anchor = document.createElement("a");
      anchor.href = ready.audioUrl;
      anchor.download = `${safeFilename}.${ready.fileExtension ?? "wav"}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    },
    [ensureTrackAudioReady]
  );

  const handleDeleteTrack = useCallback(
    (trackId: string) => {
      trackBuffersRef.current.delete(trackId);
      if (
        activeSourceRef.current.kind === "track" &&
        activeSourceRef.current.trackId === trackId
      ) {
        stopAllAudio();
        solarisSynth.stopTrackBuffer();
        setActiveSource({ kind: "synth" });
      }
      setTracks((prev) => {
        const target = prev.find((t) => t.id === trackId);
        if (target?.audioUrl && target.audioUrl.startsWith("blob:")) {
          URL.revokeObjectURL(target.audioUrl);
        }
        return prev.filter((t) => t.id !== trackId);
      });
    },
    [stopAllAudio]
  );

  const handleToggleLoop = useCallback(() => {
    setIsLooping((prev) => !prev);
  }, []);

  const handleJumpToGenerator = useCallback(() => {
    document
      .getElementById("gerador-tema")
      ?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const handleJumpToSynth = useCallback(() => {
    document
      .getElementById("sintetizador")
      ?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const handleLaunchFromHeader = () => {
    solarisSynth.playUiChime("launch");
    setMenuState("PLAYING");
    if (!isThemePlaying) {
      if (activeSource.kind === "track") {
        void playGeneratedTrack(activeSource.trackId);
      } else {
        playSynthTheme();
      }
    }
    document
      .getElementById("tela-inicial")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090E]/95">
        <div className="max-w-[1280px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#tela-inicial"
            className="font-display text-lg font-bold tracking-[0.18em] text-slate-50 whitespace-nowrap shrink-0"
          >
            SOLARIS
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <a
              href="#tela-inicial"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Tela Inicial
            </a>
            <a
              href="#gerador-tema"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Gerador de Tema
            </a>
            <a
              href="#sintetizador"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sintetizador
            </a>
            <a
              href="#galeria-sonora"
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Galeria Sonora
            </a>
          </nav>

          <button
            type="button"
            onClick={handleLaunchFromHeader}
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            Iniciar Jornada
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8 sm:py-10 space-y-10">
        <SolarisTitleScreen
          menuState={menuState}
          onChangeMenuState={setMenuState}
          isThemePlaying={isThemePlaying}
          onToggleThemePlay={handleToggleThemePlay}
          activeSource={activeSource}
          activeGeneratedTrack={activeGeneratedTrack}
          onSelectSource={handleSelectSource}
          analyser={activeAnalyser}
          volume={volume}
          onChangeVolume={handleChangeVolume}
          isLooping={isLooping}
          onToggleLoop={handleToggleLoop}
          trackCurrentTime={trackCurrentTime}
          trackDuration={trackDuration}
          onSeekTrack={handleSeekTrack}
          onJumpToGenerator={handleJumpToGenerator}
          onJumpToSynth={handleJumpToSynth}
        />

        <FreeThemeGenerator
          synthParams={synthParams}
          isSynthActiveAndPlaying={
            activeSource.kind === "synth" && isThemePlaying
          }
          remixDraft={remixDraft}
          onToggleSynthPlay={handleToggleSynthPlayFromConsole}
          onJumpToSynth={handleJumpToSynth}
          onApplyPresetToSynth={handleChangeSynthParams}
          onApplyPromptAndPlay={handleApplyPromptAndPlay}
          onBeforeGenerate={() => {
            solarisSynth.unlockAudio();
          }}
          onTrackGenerated={handleTrackGenerated}
        />

        <SynthConsole
          params={synthParams}
          onChangeParams={handleChangeSynthParams}
          onPreviewInstrument={handlePreviewInstrument}
          onStopPreview={handleStopPreview}
          isSynthActiveAndPlaying={
            activeSource.kind === "synth" && isThemePlaying
          }
          onToggleSynthPlay={handleToggleSynthPlayFromConsole}
          onResetParams={handleResetSynthParams}
        />

        <SoundtrackGallery
          tracks={tracks}
          activeSource={activeSource}
          isThemePlaying={isThemePlaying}
          loadingTrackId={loadingTrackId}
          onPlayTrack={handleGalleryPlay}
          onSetAsMainTheme={handleSetAsMainTheme}
          onEditInSynth={handleEditTrackInSynth}
          onDownloadTrack={handleDownloadTrack}
          onDeleteTrack={handleDeleteTrack}
        />
      </main>

      <footer className="border-t border-white/10 py-6 px-6">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>Solaris · Trilha Sonora & Sintetizador Espacial</span>
          <span>Síntese Web Audio API gratuita no navegador</span>
        </div>
      </footer>
    </div>
  );
}
