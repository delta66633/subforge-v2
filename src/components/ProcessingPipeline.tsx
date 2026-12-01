import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  KeyRound,
  Loader2,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { PipelineStage } from '../types/soniox';

interface ProcessingPipelineProps {
  onCancel: () => void;
  onFallbackDirectUpload: () => void;
  onResumePending: () => void;
  onBackToUpload: () => void;
}

const STEPS: Array<{
  key: string;
  label: string;
  stages: PipelineStage[];
}> = [
  { key: 'extract', label: '오디오 추출 (FFmpeg)', stages: ['extracting'] },
  { key: 'upload', label: 'Soniox 업로드', stages: ['uploading', 'creating'] },
  { key: 'poll', label: 'AI 음성 인식 및 번역', stages: ['polling', 'fetching', 'cleaning'] },
  { key: 'done', label: '자막 정돈 및 싱크 최적화', stages: ['done'] },
];

function getStepIndex(stage: PipelineStage): number {
  if (stage === 'extracting') return 0;
  if (stage === 'uploading' || stage === 'creating') return 1;
  if (stage === 'polling' || stage === 'fetching' || stage === 'cleaning') return 2;
  if (stage === 'done') return 3;
  return -1;
}

export function ProcessingPipeline({
  onCancel,
  onFallbackDirectUpload,
  onResumePending,
  onBackToUpload,
}: ProcessingPipelineProps) {
  const {
    pipelineStage,
    pipelineProgress,
    pipelineMessage,
    pipelineDetail,
    pipelineStartedAt,
    pipelineError,
    pipelineErrorObj,
    ffmpegFailedFallbackReady,
    pendingJob,
    openApiModal,
  } = useAppStore();

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!pipelineStartedAt || pipelineStage === 'error' || pipelineStage === 'done') return;
    const update = () => setElapsedSec(Math.floor((Date.now() - pipelineStartedAt) / 1000));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [pipelineStartedAt, pipelineStage]);

  const activeIdx = getStepIndex(pipelineStage);
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="mx-auto max-w-2xl py-8">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              {pipelineStage === 'error' ? '작업 처리 중 오류 발생' : '자막 생성 파이프라인 실행 중'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {pipelineMessage || '처리 상태를 준비하고 있습니다...'}
            </p>
          </div>
          <div className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
            경과 {mins}:{secs}
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          {STEPS.map((step, idx) => {
            const isCompleted = activeIdx > idx || pipelineStage === 'done';
            const isCurrent = activeIdx === idx && pipelineStage !== 'error';
            return (
              <div
                key={step.key}
                className={`rounded-xl border p-3 text-xs transition-colors ${
                  isCompleted
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : isCurrent
                      ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold mb-1">
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-current text-[10px]">
                      {idx + 1}
                    </span>
                  )}
                  <span>단계 {idx + 1}</span>
                </div>
                <div className="leading-snug">{step.label}</div>
              </div>
            );
          })}
        </div>

        {/* Progress Bar */}
        {pipelineStage !== 'error' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">{pipelineDetail || pipelineMessage}</span>
              {(pipelineStage === 'extracting' || pipelineStage === 'uploading') && (
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                  {pipelineProgress}%
                </span>
              )}
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              {pipelineStage === 'extracting' || pipelineStage === 'uploading' ? (
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${Math.max(4, pipelineProgress)}%` }}
                />
              ) : (
                <div className="h-full w-1/2 rounded-full bg-indigo-600 animate-pulse" />
              )}
            </div>
          </div>
        )}

        {/* Error Box & Contextual Recovery Actions */}
        {pipelineStage === 'error' && pipelineError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">오류 상세</div>
                <p className="text-xs leading-relaxed">{pipelineError}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {ffmpegFailedFallbackReady && (
                <button
                  type="button"
                  onClick={onFallbackDirectUpload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 text-xs font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  원본 파일 직접 업로드로 전환
                </button>
              )}

              {pipelineErrorObj?.isAuthError && (
                <button
                  type="button"
                  onClick={() => openApiModal('key')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 text-xs font-medium"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  API 키 설정 열기
                </button>
              )}

              {pipelineErrorObj?.isLimitExceeded && (
                <button
                  type="button"
                  onClick={() => openApiModal('files')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white px-3.5 py-2 text-xs font-medium"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  Soniox 계정의 미사용 파일 정리
                </button>
              )}

              {pipelineErrorObj?.isCorsOrNetworkError && (
                <button
                  type="button"
                  onClick={() => openApiModal('key')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Custom API Base URL 확인
                </button>
              )}

              {pendingJob && (
                <button
                  type="button"
                  onClick={onResumePending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 text-xs font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  진행 중 작업 이어받기 (Resume)
                </button>
              )}

              <button
                type="button"
                onClick={onBackToUpload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                설정 화면으로 돌아가기
              </button>
            </div>
          </div>
        )}

        {/* Cancel Button while active */}
        {pipelineStage !== 'error' && pipelineStage !== 'done' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300 dark:hover:bg-rose-950/30 dark:hover:text-rose-400 transition-colors"
            >
              <XCircle className="w-4 h-4" />
              작업 취소
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
