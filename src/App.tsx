import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Download,
  FileJson,
  KeyRound,
  Moon,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { ApiKeyModal } from './components/ApiKeyModal';
import { FileDropzone, type SelectedMediaState } from './components/FileDropzone';
import { SonioxConfigPanel } from './components/SonioxConfigPanel';
import { ProcessingPipeline } from './components/ProcessingPipeline';
import { VideoPreviewPlayer } from './components/VideoPreviewPlayer';
import { SubtitleStylePanel } from './components/SubtitleStylePanel';
import { SpeakerManagerPanel } from './components/SpeakerManagerPanel';
import { ExportPanel } from './components/ExportPanel';
import { SubtitleEditorList } from './components/SubtitleEditorList';
import { HistoryDrawer } from './components/HistoryDrawer';
import {
  createTranscription,
  deleteFile,
  deleteTranscription,
  estimateContextTokens,
  getTranscript,
  getTranscriptionUsage,
  listAsyncModels,
  pollTranscriptionUntilDone,
  SonioxApiError,
  uploadFileWithProgress,
} from './api/sonioxClient';
import {
  extractAudioToMp3,
  formatBytes,
  isAudioFile,
  isSonioxDirectlySupported,
} from './lib/audioExtractor';
import { extractSpeakers, hasTranslationTokens } from './lib/subtitleEngine';
import { saveHistoryRecord } from './lib/db';
import { createDemoRecord } from './lib/demoSample';
import { estimateSonioxCostBeforeStart, estimateSonioxUsage, formatSonioxUsage } from './lib/sonioxUsage';
import type { HistoryRecord, PendingJob, SonioxToken, SonioxTranscription } from './types/soniox';

type StudioTab = 'style' | 'speakers' | 'export';

export function App() {
  const {
    theme,
    toggleTheme,
    view,
    setView,
    apiKey,
    apiBaseUrl,
    apiConnected,
    openApiModal,
    setApiConnected,
    setHistoryOpen,
    historyList,
    refreshHistory,
    transcriptionConfig,
    setPipelineState,
    pendingJob,
    savePendingJob,
    activeRecord,
    openProject,
    formatOptions,
    editedCues,
    persistActiveRecord,
  } = useAppStore();

  const [media, setMedia] = useState<SelectedMediaState>({
    sourceType: 'file',
    file: null,
    audioUrl: '',
    durationSec: null,
    extractAudio: true,
  });
  const [studioTab, setStudioTab] = useState<StudioTab>('style');
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  // Sync theme class on mount
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Load IndexedDB history & verify API key silently if present
  useEffect(() => {
    void refreshHistory();
    if (apiKey) {
      listAsyncModels(apiKey, apiBaseUrl)
        .then((models) => setApiConnected(true, models))
        .catch(() => setApiConnected(false));
    }
  }, [apiKey, apiBaseUrl, refreshHistory, setApiConnected]);

  // Debounced persistence of studio edits/options back to IndexedDB
  useEffect(() => {
    if (view !== 'studio' || !activeRecord || activeRecord.sourceType === 'demo') return;
    const timer = window.setTimeout(() => {
      void persistActiveRecord();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [view, activeRecord?.id, formatOptions, editedCues, persistActiveRecord]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function finalizeTranscriptionResult(params: PendingJob & {
    completed: SonioxTranscription;
    localFile?: File | null;
    signal: AbortSignal;
  }) {
    setPipelineState({
      stage: 'fetching',
      message: '토큰 타임스탬프 결과 다운로드 중...',
      detail: 'Soniox transcript API에서 정밀 타임스탬프 토큰을 가져오고 있습니다.',
    });

    const model = params.completed.model ?? params.model;
    const [transcript, billedUsage] = await Promise.all([
      getTranscript(apiKey, params.transcriptionId, apiBaseUrl, params.signal),
      getTranscriptionUsage(apiKey, { ...params, model }, apiBaseUrl, params.signal),
    ]);
    if (params.signal.aborted) {
      throw new SonioxApiError('작업이 취소되었습니다.', { isAborted: true });
    }

    const tokens = transcript.tokens ?? [];
    const estimatedUsage = estimateSonioxUsage(
      model,
      billedUsage?.audioDurationMs || params.completed.audio_duration_ms,
      tokens,
      params.estimatedContextTokens,
    );
    const sonioxUsage = billedUsage ? { ...estimatedUsage, ...billedUsage } : estimatedUsage;
    const usageLabel = formatSonioxUsage(sonioxUsage, params.sourceType);
    if (tokens.length === 0) {
      // Still clean up remote artifacts before alerting empty speech
      if (params.autoCleanup) {
        await runAutoCleanup(params.transcriptionId, params.fileId);
      }
      savePendingJob(null);
      throw new SonioxApiError(
        `감지된 음성이 없습니다 (tokens: 0). 무음 영상이거나 오디오 트랙이 비어 있는지 확인해 주세요. ${usageLabel}`
      );
    }

    const detectedTranslation = hasTranslationTokens(tokens);
    const detectedSpeakers = extractSpeakers(tokens).length > 0;

    const record: HistoryRecord = {
      id: params.transcriptionId || `job-${Date.now()}`,
      createdAt: Date.now(),
      filename: params.filename,
      sourceType: params.sourceType,
      audioUrl: params.audioUrl,
      durationSec: params.durationSec,
      sonioxUsage,
      model,
      languageHints: params.languageHints,
      hasSpeakerDiarization: params.hasSpeakerDiarization || detectedSpeakers,
      hasTranslation: params.hasTranslation || detectedTranslation,
      translationConfig: params.translationConfig,
      tokens,
      rawText: transcript.text || tokens.map((t) => t.text).join(''),
    };

    // Persist safely to IndexedDB BEFORE deleting from Soniox server!
    await saveHistoryRecord(record);
    await refreshHistory();
    savePendingJob(null);

    if (params.autoCleanup) {
      setPipelineState({
        stage: 'cleaning',
        message: 'Soniox 서버 임시 파일 정리 중 (Auto-Cleanup)...',
        detail: '로컬 IndexedDB에 안전하게 저장 완료 후 서버 리소스를 정리합니다.',
      });
      await runAutoCleanup(params.transcriptionId, params.fileId);
    }

    setPipelineState({
      stage: 'done',
      progress: 100,
      message: '자막 정돈 및 싱크 최적화 완료!',
      detail: `${tokens.length.toLocaleString()}개의 정밀 토큰을 분석했습니다.`,
    });

    const objectUrl = params.localFile
      ? URL.createObjectURL(params.localFile)
      : params.audioUrl ?? null;

    openProject(record, {
      objectUrl,
      isAudioOnly: params.localFile ? isAudioFile(params.localFile) : false,
    });
    setStudioTab('style');
    showToast(usageLabel ? `자막 생성 완료 · ${usageLabel}` : '자막 생성 완료');
  }

  async function runAutoCleanup(transcriptionId?: string, fileId?: string) {
    // Best-effort cleanup after completed transcription is safely stored locally
    if (transcriptionId) {
      try {
        await deleteTranscription(apiKey, transcriptionId, apiBaseUrl);
      } catch {
        // non-fatal
      }
    }
    if (fileId) {
      try {
        await deleteFile(apiKey, fileId, apiBaseUrl);
      } catch {
        // non-fatal
      }
    }
  }

  async function runPipeline(forceDirectUpload = false) {
    if (!apiKey.trim()) {
      openApiModal('key');
      showToast('먼저 Soniox API 키를 입력해 주세요.');
      return;
    }

    if (media.sourceType === 'file' && !media.file) {
      showToast('영상 또는 오디오 파일을 선택해 주세요.');
      return;
    }
    if (media.sourceType === 'url' && !media.audioUrl.trim()) {
      showToast('공개 미디어 URL을 입력해 주세요.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setView('processing');
    setPipelineState({
      stage: 'extracting',
      progress: 0,
      message: '작업 초기화 중...',
      detail: '',
      startedAt: Date.now(),
      error: null,
      errorObj: null,
      ffmpegFailedFallbackReady: false,
    });

    let uploadedFileId: string | undefined;

    try {
      let source: { file_id: string } | { audio_url: string };
      let jobFilename: string;

      if (media.sourceType === 'file' && media.file) {
        jobFilename = media.file.name;
        let uploadBlob: Blob = media.file;
        let uploadName = media.file.name;

        const shouldExtract = media.extractAudio && !forceDirectUpload;
        if (shouldExtract) {
          try {
            setPipelineState({
              stage: 'extracting',
              progress: 0,
              message: '브라우저에서 경량 오디오 추출 중 (FFmpeg.wasm)...',
              detail: '단일 스레드 WASM 엔진으로 16kHz Mono MP3를 생성합니다.',
            });
            const extracted = await extractAudioToMp3(media.file, {
              signal: controller.signal,
              onProgress: (pct) => setPipelineState({ progress: pct }),
              onStatus: (msg) => setPipelineState({ detail: msg }),
            });
            uploadBlob = extracted.blob;
            uploadName = extracted.filename;
            setPipelineState({
              progress: 100,
              detail: `추출 완료: ${formatBytes(extracted.originalSize)} → ${formatBytes(extracted.extractedSize)}`,
            });
          } catch (extractErr) {
            if (extractErr instanceof DOMException && extractErr.name === 'AbortError') {
              throw new SonioxApiError('작업이 취소되었습니다.', { isAborted: true });
            }
            const canDirectFallback = isSonioxDirectlySupported(media.file);
            setPipelineState({
              stage: 'error',
              error: `FFmpeg.wasm 오디오 추출 실패: ${
                extractErr instanceof Error ? extractErr.message : String(extractErr)
              }`,
              ffmpegFailedFallbackReady: canDirectFallback,
            });
            return;
          }
        }

        // Step 2: Upload file
        setPipelineState({
          stage: 'uploading',
          progress: 0,
          message: 'Soniox 서버에 오디오 업로드 중...',
          detail: `${uploadName} (${formatBytes(uploadBlob.size)})`,
        });

        const uploaded = await uploadFileWithProgress(apiKey, uploadBlob, uploadName, {
          baseUrl: apiBaseUrl,
          signal: controller.signal,
          onProgress: (pct, loaded, total) => {
            setPipelineState({
              progress: pct,
              detail: `${formatBytes(loaded)} / ${formatBytes(total)} 업로드됨`,
            });
          },
        });
        uploadedFileId = uploaded.id;
        source = { file_id: uploaded.id };
      } else {
        const cleanUrl = media.audioUrl.trim();
        jobFilename = cleanUrl.split('/').pop()?.split('?')[0] || 'remote_audio';
        source = { audio_url: cleanUrl };
      }

      // Step 3: Create transcription job
      setPipelineState({
        stage: 'creating',
        message: 'Soniox Async 전사 작업 생성 중...',
        detail: `모델: ${transcriptionConfig.model}`,
      });

      const requestedAt = Date.now();
      const referencePrefix = transcriptionConfig.client_reference_id.trim().slice(0, 219);
      const uniqueId = crypto.randomUUID();
      const usageReferenceId = referencePrefix ? `${referencePrefix}:${uniqueId}` : uniqueId;
      const created = await createTranscription(
        apiKey,
        { ...transcriptionConfig, client_reference_id: usageReferenceId },
        source,
        apiBaseUrl,
        controller.signal
      );

      const pending: PendingJob = {
        transcriptionId: created.id,
        fileId: uploadedFileId,
        filename: jobFilename,
        sourceType: media.sourceType,
        audioUrl: media.sourceType === 'url' ? media.audioUrl.trim() : undefined,
        durationSec: media.durationSec ?? undefined,
        estimatedContextTokens: estimateContextTokens(transcriptionConfig.context),
        usageReferenceId,
        createdAt: requestedAt,
        model: transcriptionConfig.model,
        languageHints: transcriptionConfig.language_hints,
        hasSpeakerDiarization: transcriptionConfig.enable_speaker_diarization,
        hasTranslation: transcriptionConfig.translation.type !== 'none',
        translationConfig: transcriptionConfig.translation,
        autoCleanup: transcriptionConfig.autoCleanup,
      };
      savePendingJob(pending);

      // Step 4: Adaptive polling
      setPipelineState({
        stage: 'polling',
        message: 'AI 음성 인식 및 번역 처리 중...',
        detail: `상태: ${created.status} (ID: ${created.id})`,
      });

      const completed = await pollTranscriptionUntilDone(apiKey, created.id, {
        baseUrl: apiBaseUrl,
        signal: controller.signal,
        onUpdate: (job) => {
          const statusKo =
            job.status === 'queued'
              ? '대기열(Queued) 처리 대기 중...'
              : job.status === 'processing'
                ? 'AI 모델 음성 인식 및 타임스탬프 정렬 중(Processing)...'
                : job.status;
          setPipelineState({
            message: 'AI 음성 인식 및 번역 처리 중...',
            detail: `${statusKo} (ID: ${job.id})`,
          });
        },
      });

      // Step 5: Fetch tokens, save to IDB, cleanup
      await finalizeTranscriptionResult({
        ...pending,
        completed,
        localFile: media.file,
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof SonioxApiError && err.isAborted) {
        setView('upload');
        setPipelineState({ stage: 'idle', error: null, errorObj: null });
        showToast('작업이 취소되었습니다.');
        return;
      }

      const apiErr = err instanceof SonioxApiError ? err : null;
      setPipelineState({
        stage: 'error',
        error: err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.',
        errorObj: apiErr,
      });

      if (apiErr?.isAuthError) {
        openApiModal('key');
      }
    }
  }

  async function handleResumePendingJob() {
    if (!pendingJob) return;
    if (!apiKey.trim()) {
      openApiModal('key');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setView('processing');
    setPipelineState({
      stage: 'polling',
      progress: 0,
      message: '이전 작업 이어받기(Resume) 중...',
      detail: `Transcription ID: ${pendingJob.transcriptionId}`,
      startedAt: Date.now(),
      error: null,
      errorObj: null,
      ffmpegFailedFallbackReady: false,
    });

    try {
      const completed = await pollTranscriptionUntilDone(apiKey, pendingJob.transcriptionId, {
        baseUrl: apiBaseUrl,
        signal: controller.signal,
        onUpdate: (job) => {
          setPipelineState({
            detail: `상태: ${job.status} (ID: ${job.id})`,
          });
        },
      });

      await finalizeTranscriptionResult({
        ...pendingJob,
        completed,
        localFile: media.file,
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof SonioxApiError && err.isAborted) {
        setView('upload');
        setPipelineState({ stage: 'idle', error: null, errorObj: null });
        return;
      }
      setPipelineState({
        stage: 'error',
        error: err instanceof Error ? err.message : '작업 이어받기에 실패했습니다.',
        errorObj: err instanceof SonioxApiError ? err : null,
      });
    }
  }

  function handleImportJsonFile(file: File) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const tokens: SonioxToken[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.tokens)
            ? parsed.tokens
            : [];
        if (tokens.length === 0) {
          showToast('유효한 Soniox tokens 배열이 포함되지 않은 JSON 파일입니다.');
          return;
        }
        const record: HistoryRecord = {
          id: `json-${Date.now()}`,
          createdAt: Date.now(),
          filename: parsed.filename || file.name.replace(/\.soniox\.json$|\.json$/i, ''),
          sourceType: 'json',
          model: parsed.model || 'imported-json',
          languageHints: Array.isArray(parsed.languageHints) ? parsed.languageHints : [],
          hasSpeakerDiarization:
            Boolean(parsed.hasSpeakerDiarization) || extractSpeakers(tokens).length > 0,
          hasTranslation: Boolean(parsed.hasTranslation) || hasTranslationTokens(tokens),
          translationConfig: parsed.translationConfig,
          formatOptions: parsed.formatOptions,
          tokens,
          rawText: parsed.rawText || parsed.text || tokens.map((t) => t.text).join(''),
        };
        await saveHistoryRecord(record);
        await refreshHistory();
        openProject(record, { objectUrl: null, isAudioOnly: false });
        showToast(`JSON 불러오기 완료 (${tokens.length.toLocaleString()}개 토큰)`);
      } catch {
        showToast('JSON 파일을 읽는 중 오류가 발생했습니다.');
      }
    };
    reader.readAsText(file);
  }

  function handleOpenDemo() {
    const demo = createDemoRecord();
    openProject(demo, { objectUrl: null, isAudioOnly: false });
    setStudioTab('style');
    showToast('데모 샘플을 열었습니다. 스타일/화자/이중언어 전환을 실시간으로 체험해 보세요!');
  }

  const canStart =
    (media.sourceType === 'file' && media.file !== null) ||
    (media.sourceType === 'url' && media.audioUrl.trim().length > 0);
  const studioUsage = activeRecord && formatSonioxUsage(activeRecord.sonioxUsage, activeRecord.sourceType);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-4 h-14 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setView('upload')}
              className="flex items-center gap-2.5 text-left group"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs group-hover:bg-indigo-500 transition-colors">
                <Subtitles className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight truncate">
                  Soniox Subtitle Studio
                </div>
                <div className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 leading-none">
                  Client-Side Async STT · Precision Sync & SRT Engine
                </div>
              </div>
            </button>

            {view === 'studio' && activeRecord && (
              <div className="hidden md:flex items-center gap-2 pl-3 ml-2 border-l border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                <span className="truncate max-w-[240px] font-medium text-slate-700 dark:text-slate-200">
                  {activeRecord.filename}
                </span>
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">
                  {activeRecord.model}
                </span>
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {view === 'studio' && (
              <button
                type="button"
                onClick={() => setView('upload')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">새 작업</span>
              </button>
            )}

            {/* API Key Status & Button */}
            <button
              type="button"
              onClick={() => openApiModal('key')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiConnected
                    ? 'bg-emerald-500'
                    : apiKey
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
              />
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">
                {apiConnected ? 'API 연결됨' : apiKey ? 'API 키 설정됨' : 'API 키 설정'}
              </span>
            </button>

            {/* History Drawer */}
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">히스토리</span>
              {historyList.length > 0 && (
                <span className="rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-1.5 text-[10px] font-semibold">
                  {historyList.length}
                </span>
              )}
            </button>

            {/* Import JSON */}
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              title="백업한 Soniox Raw Token JSON 불러오기"
            >
              <FileJson className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden md:inline">JSON 불러오기</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportJsonFile(f);
                e.target.value = '';
              }}
            />

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="다크/라이트 모드 전환"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Pending Job Resume Banner */}
      {pendingJob && view === 'upload' && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900">
          <div className="mx-auto max-w-5xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-amber-800 dark:text-amber-200">
              이전에 진행 중이던 전사 작업이 남아 있습니다:{' '}
              <strong>{pendingJob.filename}</strong>{' '}
              <span className="font-mono opacity-75">({pendingJob.transcriptionId})</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResumePendingJob()}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white px-3 py-1 font-medium"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                이어받기 (Resume)
              </button>
              <button
                type="button"
                onClick={() => savePendingJob(null)}
                className="p-1 text-amber-700 dark:text-amber-300 hover:opacity-75"
                title="알림 닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1600px] px-4 py-6">
        {view === 'studio' && studioUsage && (
          <div className="mb-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-600 dark:text-slate-300">
            <span className="mr-2 font-semibold">Soniox 사용량</span>
            {studioUsage}
          </div>
        )}
        {view === 'upload' && (
          <div className="mx-auto max-w-5xl space-y-5">
            {/* Compact Hero */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  영상 자막(SRT) 생성 & 정밀 싱크 스튜디오
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  백엔드 없이 브라우저에서 직접 Soniox Async API(
                  <span className="font-mono text-xs">{transcriptionConfig.model}</span>)를 호출하고,
                  추가 과금 없이 무한 리포맷팅·편집하세요.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenDemo}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-3.5 py-2 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950/70 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                데모 샘플로 스튜디오 체험
              </button>
            </div>

            {/* File Dropzone */}
            <FileDropzone
              value={media}
              onChange={setMedia}
              estimatedCostUsd={estimateSonioxCostBeforeStart(
                transcriptionConfig.model,
                media.durationSec,
                estimateContextTokens(transcriptionConfig.context),
                transcriptionConfig.translation.type !== 'none',
              )}
            />

            {/* Soniox Config (2-Column Basic + Advanced Accordion) */}
            <SonioxConfigPanel />

            {/* Primary CTA */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                모든 오디오 추출, 자막 세그멘테이션 및 히스토리 저장은 사용자의 브라우저에서만
                처리됩니다.
              </p>
              <button
                type="button"
                onClick={() => void runPipeline(false)}
                disabled={!canStart}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white px-8 py-3.5 text-sm font-semibold shadow-md shadow-indigo-500/20 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                자막 생성 시작
              </button>
            </div>
          </div>
        )}

        {view === 'processing' && (
          <ProcessingPipeline
            onCancel={() => abortRef.current?.abort()}
            onFallbackDirectUpload={() => void runPipeline(true)}
            onResumePending={() => void handleResumePendingJob()}
            onBackToUpload={() => {
              setPipelineState({ stage: 'idle', error: null, errorObj: null });
              setView('upload');
            }}
          />
        )}

        {view === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Panel (45% ≈ 5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <VideoPreviewPlayer />

              {/* Bottom Tabbed Controls */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                  {[
                    { id: 'style' as const, label: '스타일/포맷', icon: SlidersHorizontal },
                    { id: 'speakers' as const, label: '화자 관리', icon: Users },
                    { id: 'export' as const, label: '내보내기', icon: Download },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = studioTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStudioTab(tab.id)}
                        className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                          active
                            ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                            : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="p-4 max-h-[430px] overflow-y-auto">
                  {studioTab === 'style' && <SubtitleStylePanel />}
                  {studioTab === 'speakers' && <SpeakerManagerPanel />}
                  {studioTab === 'export' && <ExportPanel />}
                </div>
              </div>
            </div>

            {/* Right Panel (55% ≈ 7 cols) */}
            <div className="lg:col-span-7">
              <SubtitleEditorList />
            </div>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      <ApiKeyModal />
      <HistoryDrawer />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
