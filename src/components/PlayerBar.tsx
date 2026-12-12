import { memo } from "react";
import { Pause, Play, Repeat, Volume2 } from "lucide-react";
import { ActiveThemeSource, GeneratedTrack } from "../types/solaris";
import { AudioSpectrumCanvas } from "./AudioSpectrumCanvas";

interface PlayerBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  activeSource: ActiveThemeSource;
  activeTrack: GeneratedTrack | null;
  tempoBpm: number;
  analyser: AnalyserNode | null;
  volume: number;
  onChangeVolume: (vol: number) => void;
  isLooping: boolean;
  onToggleLoop: () => void;
  trackCurrentTime: number;
  trackDuration: number;
  onSeekTrack: (seconds: number) => void;
}

function formatClockTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export const PlayerBar = memo(function PlayerBar({
  isPlaying,
  onTogglePlay,
  activeSource,
  activeTrack,
  tempoBpm,
  analyser,
  volume,
  onChangeVolume,
  isLooping,
  onToggleLoop,
  trackCurrentTime,
  trackDuration,
  onSeekTrack,
}: PlayerBarProps) {
  const isTrackMode = activeSource.kind === "track" && activeTrack !== null;
  const activeTitle = isTrackMode
    ? activeTrack.title
    : "Sintetizador do Estúdio";
  const activeMeta = isTrackMode
    ? `${activeTrack.engineLabel} · ${activeTrack.bpm} BPM`
    : `Ao vivo · ${tempoBpm} BPM`;

  return (
    <aside
      aria-label="Reprodutor de música do estúdio"
      className="sticky bottom-0 z-30 border-t border-white/10 bg-[#07090E]/95 backdrop-blur-md"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3 sm:gap-5">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pausar música" : "Tocar música"}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <div className="min-w-0 flex-1 sm:max-w-[260px]">
          <div className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
            {activeTitle}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
            {activeMeta}
          </div>
        </div>

        {isTrackMode && trackDuration > 0 ? (
          <div className="hidden sm:flex items-center gap-2.5 flex-1 min-w-0">
            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
              {formatClockTime(trackCurrentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={trackDuration}
              step={0.1}
              value={Math.min(trackCurrentTime, trackDuration)}
              onChange={(e) => onSeekTrack(Number(e.target.value))}
              aria-label="Posição da reprodução"
              className="w-full solaris-slider"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
              {formatClockTime(trackDuration)}
            </span>
          </div>
        ) : (
          <div className="hidden md:block flex-1 min-w-[140px] max-w-[360px]">
            <AudioSpectrumCanvas
              analyser={analyser}
              isPlaying={isPlaying}
              height={28}
            />
          </div>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          {isTrackMode && (
            <button
              type="button"
              onClick={onToggleLoop}
              aria-pressed={isLooping}
              title={isLooping ? "Repetição ligada" : "Repetição desligada"}
              className={`p-2 rounded-lg border transition-colors ${
                isLooping
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-300"
                  : "border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="hidden sm:flex items-center gap-2 w-28">
            <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Volume principal"
              className="w-full solaris-slider"
            />
          </div>
        </div>
      </div>
    </aside>
  );
});
