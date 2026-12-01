import { create } from 'zustand';
import {
  DEFAULT_FORMAT_OPTIONS,
  DEFAULT_TRANSCRIPTION_CONFIG,
  FALLBACK_ASYNC_MODELS,
  type HistoryRecord,
  type PendingJob,
  type PipelineStage,
  type SonioxModel,
  type SubtitleCue,
  type SubtitleFormatOptions,
  type TranscriptionRequestConfig,
} from '../types/soniox';
import { DEFAULT_SONIOX_BASE_URL, type SonioxApiError } from '../api/sonioxClient';
import { calculateCps, generateSubtitles } from '../lib/subtitleEngine';
import {
  deleteHistoryRecord,
  listHistoryRecords,
  saveHistoryRecord,
} from '../lib/db';

const LS_API_KEY = 'soniox_studio_api_key';
const SS_API_KEY = 'soniox_studio_api_key_session';
const LS_STORAGE_MODE = 'soniox_studio_key_storage';
const LS_BASE_URL = 'soniox_studio_base_url';
const LS_THEME = 'soniox_studio_theme';
const LS_PENDING_JOB = 'soniox_studio_pending_job';

function safeStorageGet(storage: Storage, key: string): string {
  try {
    return storage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function safeStorageSet(storage: Storage, key: string, value: string): void {
  try {
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    // ignore private mode / quota errors
  }
}

function loadInitialKey(): { apiKey: string; storageMode: 'local' | 'session' } {
  const mode = safeStorageGet(localStorage, LS_STORAGE_MODE) === 'session' ? 'session' : 'local';
  const sessionKey = safeStorageGet(sessionStorage, SS_API_KEY);
  const localKey = safeStorageGet(localStorage, LS_API_KEY);
  if (mode === 'session' && sessionKey) {
    return { apiKey: sessionKey, storageMode: 'session' };
  }
  if (localKey) {
    return { apiKey: localKey, storageMode: 'local' };
  }
  if (sessionKey) {
    return { apiKey: sessionKey, storageMode: 'session' };
  }
  return { apiKey: '', storageMode: mode };
}

function loadInitialTheme(): 'dark' | 'light' {
  const saved = safeStorageGet(localStorage, LS_THEME);
  if (saved === 'dark' || saved === 'light') return saved;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function loadPendingJob(): PendingJob | null {
  try {
    const raw = localStorage.getItem(LS_PENDING_JOB);
    if (!raw) return null;
    return JSON.parse(raw) as PendingJob;
  } catch {
    return null;
  }
}

function reindexCues(cues: SubtitleCue[]): SubtitleCue[] {
  return cues.map((c, idx) => ({
    ...c,
    index: idx + 1,
    lines: c.text.split('\n'),
    cps: calculateCps(c.text, c.startMs, c.endMs),
  }));
}

export interface AppState {
  // Theme & UI
  theme: 'dark' | 'light';
  view: 'upload' | 'processing' | 'studio';
  apiModalOpen: boolean;
  apiModalTab: 'key' | 'files';
  historyOpen: boolean;

  // API Auth & Connection
  apiKey: string;
  keyStorageMode: 'local' | 'session';
  apiBaseUrl: string;
  apiConnected: boolean;
  availableModels: SonioxModel[];

  // Request Config
  transcriptionConfig: TranscriptionRequestConfig;

  // Pipeline Execution State
  pipelineStage: PipelineStage;
  pipelineProgress: number;
  pipelineMessage: string;
  pipelineDetail: string;
  pipelineStartedAt: number | null;
  pipelineError: string | null;
  pipelineErrorObj: SonioxApiError | null;
  ffmpegFailedFallbackReady: boolean;
  pendingJob: PendingJob | null;

  // Active Studio Project
  activeRecord: HistoryRecord | null;
  mediaObjectUrl: string | null;
  mediaIsAudioOnly: boolean;
  formatOptions: SubtitleFormatOptions;
  autoCues: SubtitleCue[];
  editedCues: SubtitleCue[] | null;

  // Playback Sync
  currentTimeMs: number;
  seekRequest: { ms: number; nonce: number } | null;

  // History
  historyList: HistoryRecord[];

  // Actions
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setView: (view: 'upload' | 'processing' | 'studio') => void;
  openApiModal: (tab?: 'key' | 'files') => void;
  closeApiModal: () => void;
  setHistoryOpen: (open: boolean) => void;

  saveApiSettings: (apiKey: string, storageMode: 'local' | 'session', baseUrl: string) => void;
  setApiConnected: (connected: boolean, models?: SonioxModel[]) => void;

  updateTranscriptionConfig: (patch: Partial<TranscriptionRequestConfig>) => void;
  updateContextConfig: (patch: Partial<TranscriptionRequestConfig['context']>) => void;

  setPipelineState: (patch: {
    stage?: PipelineStage;
    progress?: number;
    message?: string;
    detail?: string;
    startedAt?: number | null;
    error?: string | null;
    errorObj?: SonioxApiError | null;
    ffmpegFailedFallbackReady?: boolean;
  }) => void;
  savePendingJob: (job: PendingJob | null) => void;

  openProject: (
    record: HistoryRecord,
    media?: { objectUrl: string | null; isAudioOnly: boolean }
  ) => void;
  attachMediaUrl: (objectUrl: string, isAudioOnly: boolean) => void;

  updateFormatOptions: (patch: Partial<SubtitleFormatOptions>) => void;
  setSpeakerName: (speakerId: string, name: string) => void;
  resetFormatOptions: () => void;

  // Inline Editing
  getDisplayCues: () => SubtitleCue[];
  updateCueText: (cueId: string, text: string) => void;
  updateCueTiming: (cueId: string, startMs: number, endMs: number) => void;
  mergeCueWithNext: (cueId: string) => void;
  splitCueAt: (cueId: string, cursorPos: number) => void;
  deleteCue: (cueId: string) => void;
  resetManualEdits: () => void;

  // Playback
  setCurrentTimeMs: (ms: number) => void;
  requestSeek: (ms: number) => void;

  // History
  refreshHistory: () => Promise<void>;
  persistActiveRecord: () => Promise<void>;
  removeHistoryItem: (id: string) => Promise<void>;
}

const initialKey = loadInitialKey();
const initialBaseUrl = safeStorageGet(localStorage, LS_BASE_URL) || DEFAULT_SONIOX_BASE_URL;

export const useAppStore = create<AppState>((set, get) => ({
  theme: loadInitialTheme(),
  view: 'upload',
  apiModalOpen: false,
  apiModalTab: 'key',
  historyOpen: false,

  apiKey: initialKey.apiKey,
  keyStorageMode: initialKey.storageMode,
  apiBaseUrl: initialBaseUrl,
  apiConnected: false,
  availableModels: FALLBACK_ASYNC_MODELS,

  transcriptionConfig: { ...DEFAULT_TRANSCRIPTION_CONFIG },

  pipelineStage: 'idle',
  pipelineProgress: 0,
  pipelineMessage: '',
  pipelineDetail: '',
  pipelineStartedAt: null,
  pipelineError: null,
  pipelineErrorObj: null,
  ffmpegFailedFallbackReady: false,
  pendingJob: loadPendingJob(),

  activeRecord: null,
  mediaObjectUrl: null,
  mediaIsAudioOnly: false,
  formatOptions: { ...DEFAULT_FORMAT_OPTIONS },
  autoCues: [],
  editedCues: null,

  currentTimeMs: 0,
  seekRequest: null,

  historyList: [],

  setTheme: (theme) => {
    safeStorageSet(localStorage, LS_THEME, theme);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setView: (view) => set({ view }),

  openApiModal: (tab = 'key') => set({ apiModalOpen: true, apiModalTab: tab }),
  closeApiModal: () => set({ apiModalOpen: false }),
  setHistoryOpen: (open) => set({ historyOpen: open }),

  saveApiSettings: (apiKey, storageMode, baseUrl) => {
    const cleanKey = apiKey.trim();
    const cleanUrl = baseUrl.trim() || DEFAULT_SONIOX_BASE_URL;
    safeStorageSet(localStorage, LS_STORAGE_MODE, storageMode);
    safeStorageSet(localStorage, LS_BASE_URL, cleanUrl);
    if (storageMode === 'local') {
      safeStorageSet(localStorage, LS_API_KEY, cleanKey);
      safeStorageSet(sessionStorage, SS_API_KEY, '');
    } else {
      safeStorageSet(sessionStorage, SS_API_KEY, cleanKey);
      safeStorageSet(localStorage, LS_API_KEY, '');
    }
    set({
      apiKey: cleanKey,
      keyStorageMode: storageMode,
      apiBaseUrl: cleanUrl,
      apiConnected: cleanKey ? get().apiConnected : false,
    });
  },

  setApiConnected: (connected, models) =>
    set((state) => ({
      apiConnected: connected,
      availableModels: models && models.length > 0 ? models : state.availableModels,
    })),

  updateTranscriptionConfig: (patch) =>
    set((state) => ({
      transcriptionConfig: { ...state.transcriptionConfig, ...patch },
    })),

  updateContextConfig: (patch) =>
    set((state) => ({
      transcriptionConfig: {
        ...state.transcriptionConfig,
        context: { ...state.transcriptionConfig.context, ...patch },
      },
    })),

  setPipelineState: (patch) =>
    set((state) => ({
      pipelineStage: patch.stage ?? state.pipelineStage,
      pipelineProgress: patch.progress ?? state.pipelineProgress,
      pipelineMessage: patch.message ?? state.pipelineMessage,
      pipelineDetail: patch.detail ?? state.pipelineDetail,
      pipelineStartedAt:
        patch.startedAt !== undefined ? patch.startedAt : state.pipelineStartedAt,
      pipelineError: patch.error !== undefined ? patch.error : state.pipelineError,
      pipelineErrorObj: patch.errorObj !== undefined ? patch.errorObj : state.pipelineErrorObj,
      ffmpegFailedFallbackReady:
        patch.ffmpegFailedFallbackReady !== undefined
          ? patch.ffmpegFailedFallbackReady
          : state.ffmpegFailedFallbackReady,
    })),

  savePendingJob: (job) => {
    try {
      if (job) localStorage.setItem(LS_PENDING_JOB, JSON.stringify(job));
      else localStorage.removeItem(LS_PENDING_JOB);
    } catch {
      // ignore
    }
    set({ pendingJob: job });
  },

  openProject: (record, media) => {
    const prevUrl = get().mediaObjectUrl;
    if (media && prevUrl && prevUrl !== media.objectUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }

    const nextOptions: SubtitleFormatOptions = {
      ...DEFAULT_FORMAT_OPTIONS,
      ...(record.formatOptions ?? {}),
      translationOutputMode:
        record.formatOptions?.translationOutputMode ??
        (record.hasTranslation ? 'translated' : 'original'),
    };

    const autoCues = generateSubtitles(record.tokens, nextOptions);

    set({
      activeRecord: record,
      formatOptions: nextOptions,
      autoCues,
      editedCues: record.editedCues ?? null,
      mediaObjectUrl: media ? media.objectUrl : record.audioUrl ?? null,
      mediaIsAudioOnly: media ? media.isAudioOnly : false,
      currentTimeMs: 0,
      view: 'studio',
      pipelineStage: 'idle',
      pipelineError: null,
      pipelineErrorObj: null,
      ffmpegFailedFallbackReady: false,
    });
  },

  attachMediaUrl: (objectUrl, isAudioOnly) => {
    const prevUrl = get().mediaObjectUrl;
    if (prevUrl && prevUrl !== objectUrl && prevUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevUrl);
    }
    set({ mediaObjectUrl: objectUrl, mediaIsAudioOnly: isAudioOnly });
  },

  updateFormatOptions: (patch) => {
    const state = get();
    const nextOptions: SubtitleFormatOptions = {
      ...state.formatOptions,
      ...patch,
      speakerNames: patch.speakerNames
        ? { ...patch.speakerNames }
        : { ...state.formatOptions.speakerNames },
    };
    const tokens = state.activeRecord?.tokens ?? [];
    const autoCues = generateSubtitles(tokens, nextOptions);

    set({
      formatOptions: nextOptions,
      autoCues,
      // When user explicitly changes formatting controls, show live reformatted autoCues
      editedCues: null,
    });
  },

  setSpeakerName: (speakerId, name) => {
    const current = get().formatOptions.speakerNames;
    get().updateFormatOptions({
      speakerNames: { ...current, [speakerId]: name },
    });
  },

  resetFormatOptions: () => {
    const state = get();
    const nextOptions: SubtitleFormatOptions = {
      ...DEFAULT_FORMAT_OPTIONS,
      translationOutputMode: state.activeRecord?.hasTranslation ? 'translated' : 'original',
    };
    const autoCues = generateSubtitles(state.activeRecord?.tokens ?? [], nextOptions);
    set({ formatOptions: nextOptions, autoCues, editedCues: null });
  },

  getDisplayCues: () => {
    const s = get();
    return s.editedCues ?? s.autoCues;
  },

  updateCueText: (cueId, text) => {
    const base = get().editedCues ?? get().autoCues;
    const next = reindexCues(
      base.map((c) => (c.id === cueId ? { ...c, text, isEdited: true } : c))
    );
    set({ editedCues: next });
  },

  updateCueTiming: (cueId, startMs, endMs) => {
    const base = get().editedCues ?? get().autoCues;
    const safeStart = Math.max(0, Math.round(startMs));
    const safeEnd = Math.max(safeStart + 100, Math.round(endMs));
    const next = reindexCues(
      base
        .map((c) =>
          c.id === cueId ? { ...c, startMs: safeStart, endMs: safeEnd, isEdited: true } : c
        )
        .sort((a, b) => a.startMs - b.startMs)
    );
    set({ editedCues: next });
  },

  mergeCueWithNext: (cueId) => {
    const base = get().editedCues ?? get().autoCues;
    const idx = base.findIndex((c) => c.id === cueId);
    if (idx < 0 || idx >= base.length - 1) return;

    const a = base[idx];
    const b = base[idx + 1];
    const merged: SubtitleCue = {
      ...a,
      endMs: Math.max(a.endMs, b.endMs),
      text: `${a.text}\n${b.text}`.trim(),
      isEdited: true,
    };
    const next = [...base.slice(0, idx), merged, ...base.slice(idx + 2)];
    set({ editedCues: reindexCues(next) });
  },

  splitCueAt: (cueId, cursorPos) => {
    const base = get().editedCues ?? get().autoCues;
    const idx = base.findIndex((c) => c.id === cueId);
    if (idx < 0) return;

    const cue = base[idx];
    const text = cue.text;
    const safePos =
      cursorPos > 0 && cursorPos < text.length ? cursorPos : Math.floor(text.length / 2);

    const leftText = text.slice(0, safePos).trim();
    const rightText = text.slice(safePos).trim();
    if (!leftText || !rightText) return;

    const totalLen = Math.max(1, leftText.length + rightText.length);
    const ratio = Math.min(0.85, Math.max(0.15, leftText.length / totalLen));
    const midMs = Math.round(cue.startMs + (cue.endMs - cue.startMs) * ratio);
    const gap = Math.min(40, Math.floor((cue.endMs - cue.startMs) / 10));

    const first: SubtitleCue = {
      ...cue,
      id: `${cue.id}-a-${Date.now()}`,
      endMs: Math.max(cue.startMs + 100, midMs - Math.floor(gap / 2)),
      text: leftText,
      isEdited: true,
    };
    const second: SubtitleCue = {
      ...cue,
      id: `${cue.id}-b-${Date.now()}`,
      startMs: Math.min(cue.endMs - 100, first.endMs + gap),
      text: rightText,
      isEdited: true,
    };

    const next = [...base.slice(0, idx), first, second, ...base.slice(idx + 1)];
    set({ editedCues: reindexCues(next) });
  },

  deleteCue: (cueId) => {
    const base = get().editedCues ?? get().autoCues;
    const next = base.filter((c) => c.id !== cueId);
    set({ editedCues: reindexCues(next) });
  },

  resetManualEdits: () => {
    set({ editedCues: null });
  },

  setCurrentTimeMs: (ms) => set({ currentTimeMs: ms }),
  requestSeek: (ms) => set({ seekRequest: { ms: Math.max(0, ms), nonce: Date.now() + Math.random() } }),

  refreshHistory: async () => {
    try {
      const items = await listHistoryRecords();
      set({ historyList: items });
    } catch {
      // ignore IDB unavailable in restricted contexts
    }
  },

  persistActiveRecord: async () => {
    const state = get();
    if (!state.activeRecord) return;
    const updated: HistoryRecord = {
      ...state.activeRecord,
      formatOptions: state.formatOptions,
      editedCues: state.editedCues,
    };
    try {
      await saveHistoryRecord(updated);
      set({ activeRecord: updated });
      await get().refreshHistory();
    } catch {
      // ignore
    }
  },

  removeHistoryItem: async (id) => {
    try {
      await deleteHistoryRecord(id);
      await get().refreshHistory();
    } catch {
      // ignore
    }
  },
}));
