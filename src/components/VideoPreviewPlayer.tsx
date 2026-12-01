import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileVideo,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatSrtTimestamp } from '../lib/srtFormatter';
import { isAudioFile } from '../lib/audioExtractor';

const RATES = [0.5, 1, 1.5, 2];

export function VideoPreviewPlayer() {
  const {
    mediaObjectUrl,
    mediaIsAudioOnly,
    activeRecord,
    autoCues,
    editedCues,
    currentTimeMs,
    seekRequest,
    setCurrentTimeMs,
    attachMediaUrl,
  } = useAppStore();

  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const [playing, setPlaying] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);

  const cues = editedCues ?? autoCues;

  // Find active cue(s) at currentTimeMs
  const activeCue = useMemo(() => {
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (currentTimeMs >= c.startMs && currentTimeMs <= c.endMs) {
        return c;
      }
      if (c.startMs > currentTimeMs) break;
    }
    return null;
  }, [cues, currentTimeMs]);

  // Handle seek requests from SubtitleEditorList clicks
  useEffect(() => {
    if (!seekRequest) return;
    const el = mediaRef.current;
    if (el && mediaObjectUrl) {
      el.currentTime = seekRequest.ms / 1000;
      setCurrentTimeMs(seekRequest.ms);
    } else {
      // Even without media attached, jump virtual playhead to inspect overlay
      setCurrentTimeMs(seekRequest.ms);
    }
  }, [seekRequest, mediaObjectUrl, setCurrentTimeMs]);

  // Spacebar shortcut for play/pause when not typing in an input/textarea
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const el = mediaRef.current;
      if (!el || !mediaObjectUrl) return;
      e.preventDefault();
      if (el.paused) void el.play();
      else el.pause();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mediaObjectUrl]);

  function togglePlay() {
    const el = mediaRef.current;
    if (!el || !mediaObjectUrl) return;
    if (el.paused) void el.play();
    else el.pause();
  }

  function seekBy(deltaMs: number) {
    const el = mediaRef.current;
    if (el && mediaObjectUrl) {
      const next = Math.max(0, Math.min(el.duration || 0, el.currentTime + deltaMs / 1000));
      el.currentTime = next;
      setCurrentTimeMs(Math.round(next * 1000));
    } else {
      setCurrentTimeMs(Math.max(0, currentTimeMs + deltaMs));
    }
  }

  function cycleRate() {
    const idx = RATES.indexOf(playbackRate);
    const next = RATES[(idx + 1) % RATES.length];
    setPlaybackRate(next);
    if (mediaRef.current) mediaRef.current.playbackRate = next;
  }

  function handleAttachFile(file: File) {
    const url = URL.createObjectURL(file);
    attachMediaUrl(url, isAudioFile(file));
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden shadow-sm">
      {/* Video Viewport */}
      <div className="relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden">
        {mediaObjectUrl ? (
          <>
            <video
              ref={mediaRef}
              src={mediaObjectUrl}
              muted={muted}
              playsInline
              onClick={togglePlay}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur)) setDurationMs(Math.round(dur * 1000));
              }}
              onTimeUpdate={(e) => {
                setCurrentTimeMs(Math.round(e.currentTarget.currentTime * 1000));
              }}
              className={`w-full h-full object-contain cursor-pointer ${
                mediaIsAudioOnly ? 'opacity-10' : ''
              }`}
            />
            {mediaIsAudioOnly && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                <Volume2 className="w-10 h-10 mb-2 text-indigo-400" />
                <div className="text-xs font-medium text-slate-300">
                  {activeRecord?.filename ?? '오디오 트랙 재생 중'}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center text-center px-6 py-8">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800/80 text-indigo-400">
              <FileVideo className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              로컬 영상/오디오가 연결되어 있지 않습니다
            </p>
            <p className="mt-1 text-xs text-slate-400 max-w-xs">
              히스토리·JSON 복원 또는 데모 모드에서는 원본 영상을 다시 연결하면 실시간 싱크를
              직접 눈으로 확인할 수 있습니다.
            </p>
            <button
              type="button"
              onClick={() => attachInputRef.current?.click()}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 text-xs font-medium transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              영상/오디오 파일 연결
            </button>
          </div>
        )}

        <input
          ref={attachInputRef}
          type="file"
          accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a,.ogg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleAttachFile(f);
            e.target.value = '';
          }}
        />

        {/* Real-time Subtitle Overlay */}
        {activeCue && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
            <div className="max-w-[92%] rounded-lg bg-black/72 px-3.5 py-1.5 text-center backdrop-blur-[2px]">
              {activeCue.lines.map((line, i) => (
                <div
                  key={i}
                  className="subtitle-overlay-text text-white text-sm sm:text-base font-medium leading-snug tracking-tight"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Player Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-900 text-slate-200 border-t border-slate-800">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!mediaObjectUrl}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors"
            title="재생/일시정지 (Space)"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => seekBy(-5000)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-800 text-slate-300"
            title="5초 뒤로"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            -5s
          </button>
          <button
            type="button"
            onClick={() => seekBy(5000)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-800 text-slate-300"
            title="5초 앞으로"
          >
            +5s
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="font-mono text-[11px] text-slate-300">
          {formatSrtTimestamp(currentTimeMs).slice(0, 8)}
          {durationMs > 0 ? ` / ${formatSrtTimestamp(durationMs).slice(0, 8)}` : ''}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleRate}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-1 font-mono text-xs text-slate-200"
            title="재생 속도 변경"
          >
            {playbackRate}x
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            disabled={!mediaObjectUrl}
            className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-40 text-slate-300"
            title={muted ? '음소거 해제' : '음소거'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {mediaObjectUrl && (
            <button
              type="button"
              onClick={() => attachInputRef.current?.click()}
              className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              title="다른 영상 파일 연결"
            >
              교체
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
