import { memo, useState } from "react";
import {
  Check,
  Disc3,
  Download,
  Loader2,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { SOLARIS_ALBUM_COVER, SYNTH_TIMBRES } from "../data/presets";
import { ActiveThemeSource, GeneratedTrack } from "../types/solaris";

interface SoundtrackGalleryProps {
  tracks: GeneratedTrack[];
  activeSource: ActiveThemeSource;
  isThemePlaying: boolean;
  loadingTrackId: string | null;
  onPlayTrack: (trackId: string) => void;
  onSetAsMainTheme: (trackId: string) => void;
  onEditInSynth: (trackId: string) => void;
  onDownloadTrack: (trackId: string) => void;
  onDeleteTrack: (trackId: string) => void;
}

export const SoundtrackGallery = memo(function SoundtrackGallery({
  tracks,
  activeSource,
  isThemePlaying,
  loadingTrackId,
  onPlayTrack,
  onSetAsMainTheme,
  onEditInSynth,
  onDownloadTrack,
  onDeleteTrack,
}: SoundtrackGalleryProps) {
  const [coverFailed, setCoverFailed] = useState(false);

  const formatBytes = (bytes: number): string => {
    if (!bytes) return "Áudio otimizado";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(2)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  };

  return (
    <section
      id="galeria-sonora"
      className="rounded-xl border border-white/10 bg-[#0E131E] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-amber-400">
            Histórico Salvo no Navegador
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
            Galeria Sonora de Solaris
          </h2>
          <p className="text-sm text-slate-300">
            Suas músicas criadas ficam salvas automaticamente aqui mesmo se
            você fechar ou atualizar a página. Ouça, baixe ou defina como tema
            principal.
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
          {tracks.length}{" "}
          {tracks.length === 1 ? "faixa salva" : "faixas salvas"}
        </div>
      </div>

      {tracks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/15 bg-[#07090E]/50 px-6 py-12 text-center space-y-2">
          <Disc3 className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-medium text-slate-200">
            Nenhuma música salva ainda
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Use o gerador acima para criar sua primeira trilha sonora em FLAC,
            Opus ou WAV gratuitamente — ela ficará guardada aqui para você
            reouvir e baixar quando quiser.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/10">
          {tracks.map((track) => {
            const isSelected =
              activeSource.kind === "track" &&
              activeSource.trackId === track.id;
            const isPlayingThis = isSelected && isThemePlaying;
            const isPreparing = loadingTrackId === track.id;
            const timbreName =
              SYNTH_TIMBRES.find((t) => t.id === track.timbre)?.name ??
              "Cordas Analógicas";

            return (
              <div
                key={track.id}
                className="py-5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-14 h-14 rounded-lg overflow-hidden border border-white/10 bg-[#131A29] shrink-0">
                    {!coverFailed ? (
                      <img
                        src={SOLARIS_ALBUM_COVER}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        decoding="async"
                        onError={() => setCoverFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-6 h-6 text-amber-400" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-slate-100 truncate">
                      {track.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span>{track.engineLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{timbreName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{track.durationSeconds}s</span>
                      <span aria-hidden="true">·</span>
                      <span>{track.bpm} BPM</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatBytes(track.byteLength)}
                        {track.savingsPercent && track.savingsPercent > 0
                          ? ` (-${track.savingsPercent}% peso)`
                          : ""}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{track.createdAt}</span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 max-w-2xl leading-relaxed">
                      {track.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => onPlayTrack(track.id)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    {isPreparing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Preparando...</span>
                      </>
                    ) : isPlayingThis ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>Pausar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Ouvir</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => onSetAsMainTheme(track.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                      isSelected
                        ? "bg-amber-500 text-slate-950"
                        : "border border-amber-500/40 text-amber-300 hover:bg-amber-500/15"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>
                      {isSelected
                        ? "Tema Ativo na Tela Inicial"
                        : "Definir na Tela Inicial"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditInSynth(track.id)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 hover:border-sky-400/60 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Editar no Sintetizador</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => onDownloadTrack(track.id)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 text-slate-200 hover:border-white/30 disabled:opacity-50 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Baixar {(track.fileExtension ?? "wav").toUpperCase()}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTrack(track.id)}
                    aria-label={`Remover faixa ${track.title}`}
                    title="Remover do histórico"
                    className="inline-flex items-center justify-center p-2 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 hover:border-rose-400/40 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});

