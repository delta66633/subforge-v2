import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  AlertTriangle,
  FileAudio,
  FileVideo,
  Globe,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  formatBytes,
  formatDurationHuman,
  isAudioFile,
  isSonioxDirectlySupported,
  probeMediaDuration,
  shouldRecommendExtraction,
} from '../lib/audioExtractor';
import { formatSonioxEstimatedCost } from '../lib/sonioxUsage';

const ACCEPTED_EXTS =
  '.mp4,.mov,.webm,.mkv,.avi,.m4v,.mp3,.wav,.m4a,.aac,.flac,.ogg,video/*,audio/*';

export interface SelectedMediaState {
  sourceType: 'file' | 'url';
  file: File | null;
  audioUrl: string;
  durationSec: number | null;
  extractAudio: boolean;
}

interface FileDropzoneProps {
  value: SelectedMediaState;
  onChange: Dispatch<SetStateAction<SelectedMediaState>>;
  estimatedCostUsd?: number;
}

export function FileDropzone({ value, onChange, estimatedCostUsd }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [probingFile, setProbingFile] = useState<File | null>(null);

  async function handleFileSelect(file: File) {
    const recommended = shouldRecommendExtraction(file);
    setProbingFile(file);
    onChange((current) => ({
      ...current,
      sourceType: 'file',
      file,
      durationSec: null,
      extractAudio: recommended,
    }));
    const dur = await probeMediaDuration(file);
    onChange((current) => current.file === file ? { ...current, durationSec: dur } : current);
    setProbingFile((current) => current === file ? null : current);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelect(file);
  }

  const exceeds300Min = value.durationSec !== null && value.durationSec > 300 * 60;
  const directSupported = value.file ? isSonioxDirectlySupported(value.file) : true;
  const audioOnly = value.file ? isAudioFile(value.file) : false;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
      {/* Mode Switch Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-4 pt-2 gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...value, sourceType: 'file' })}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
            value.sourceType === 'file'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Upload className="w-4 h-4" />
          로컬 파일 업로드
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...value, sourceType: 'url' })}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
            value.sourceType === 'url'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Globe className="w-4 h-4" />
          공개 URL 입력 (audio_url)
        </button>
      </div>

      <div className="p-5">
        {value.sourceType === 'file' ? (
          <>
            {!value.file ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`group cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-all ${
                  dragging
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPTED_EXTS}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileSelect(f);
                    e.target.value = '';
                  }}
                />
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  영상 또는 오디오 파일을 여기에 끌어다 놓거나 클릭하여 선택하세요
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  지원 포맷: MP4, MOV, WebM, MKV, AVI, M4V, MP3, WAV, M4A, AAC, FLAC, OGG (최대 300분)
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* Selected file summary card */}
                <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    {audioOnly ? (
                      <FileAudio className="w-6 h-6" />
                    ) : (
                      <FileVideo className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate text-slate-900 dark:text-slate-100">
                      {value.file.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatBytes(value.file.size)}</span>
                      {value.durationSec !== null && (
                        <span>재생 시간: {formatDurationHuman(value.durationSec)}</span>
                      )}
                      <span>{audioOnly ? '오디오 파일' : '영상 파일'}</span>
                    </div>
                    <p role="status" className="mt-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                      {estimatedCostUsd !== undefined
                        ? formatSonioxEstimatedCost(estimatedCostUsd)
                        : probingFile === value.file
                          ? '예상 비용 계산 중…'
                          : '예상 비용을 계산할 수 없습니다'}
                    </p>
                    {estimatedCostUsd !== undefined && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        재생 시간과 현재 설정 기준이며 실제 사용료는 자막 생성 후 확인할 수 있습니다.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        file: null,
                        durationSec: null,
                      })
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="파일 제거"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 300-min limit warning */}
                {exceeds300Min && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>300분(5시간) 초과 경고:</strong> Soniox Async API의 단일 파일 최대
                      길이는 300분입니다. 긴 영상은 분할한 뒤 업로드하는 것을 권장합니다.
                    </div>
                  </div>
                )}

                {/* Audio Extraction Toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      <Sparkles className="w-4 h-4 text-indigo-500" />
                      브라우저 오디오 추출 모드 (16kHz Mono MP3)
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!directSupported
                        ? '이 컨테이너 포맷은 Soniox에 직접 업로드할 수 없어 오디오 추출이 필수입니다.'
                        : value.extractAudio
                          ? '대용량 영상에서 경량 오디오만 추출해 업로드 속도와 Soniox 용량을 크게 절약합니다.'
                          : '원본 파일 그대로 Soniox 서버에 직접 업로드합니다.'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {value.extractAudio ? '추출 후 업로드' : '원본 직접 업로드'}
                    </span>
                    <input
                      type="checkbox"
                      checked={value.extractAudio}
                      disabled={!directSupported}
                      onChange={(e) => onChange({ ...value, extractAudio: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="relative w-10 h-5.5 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:bg-indigo-600 peer-disabled:opacity-60 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4.5 after:h-4.5 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-4.5" />
                  </label>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm font-medium">
              공개 접근 가능한 오디오/영상 URL
            </label>
            <input
              type="url"
              value={value.audioUrl}
              onChange={(e) => onChange({ ...value, audioUrl: e.target.value })}
              placeholder="https://example.com/media/interview.mp3"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Soniox 서버가 직접 다운로드할 수 있는 공개 URL(MP3, WAV, M4A, MP4 등)을 입력하면
              파일 업로드 단계를 건너뛰고 즉시 전사를 시작합니다.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
