export type TranslationStatus = 'none' | 'original' | 'translation';

export interface SonioxToken {
  text: string;
  start_ms?: number;
  end_ms?: number;
  confidence?: number;
  speaker?: string;
  language?: string;
  source_language?: string;
  translation_status?: TranslationStatus;
}

export interface SonioxModel {
  id: string;
  name?: string;
  description?: string;
  type?: string;
  languages?: Array<{ code: string; name: string }>;
}

export interface SonioxFile {
  id: string;
  filename: string;
  size: number;
  created_at: string;
}

export type TranscriptionStatus = 'queued' | 'processing' | 'completed' | 'error';

export interface SonioxTranscription {
  id: string;
  status: TranscriptionStatus;
  created_at?: string;
  model?: string;
  filename?: string;
  audio_duration_ms?: number;
  error_type?: string;
  error_message?: string;
  file_id?: string;
  audio_url?: string;
  client_reference_id?: string;
}

export interface SonioxTranscriptResponse {
  id: string;
  text: string;
  tokens: SonioxToken[];
}

export type TranslationConfig =
  | { type: 'none' }
  | { type: 'one_way'; target_language: string }
  | { type: 'two_way'; language_a: string; language_b: string };

export interface ContextGeneralEntry {
  key: string;
  value: string;
}

export interface ContextTranslationTerm {
  source: string;
  target: string;
}

export interface StructuredContext {
  general?: ContextGeneralEntry[];
  text?: string;
  terms?: string[];
  translation_terms?: ContextTranslationTerm[];
}

export interface TranscriptionRequestConfig {
  model: string;
  enable_speaker_diarization: boolean;
  enable_language_identification: boolean;
  language_hints: string[];
  language_hints_strict: boolean;
  translation: TranslationConfig;
  context: {
    general: ContextGeneralEntry[];
    text: string;
    terms: string[];
    translation_terms: ContextTranslationTerm[];
  };
  client_reference_id: string;
  autoCleanup: boolean;
}

export type WidthMode = 'visual' | 'chars';

export type SpeakerLabelFormat = 'bracket' | 'colon' | 'dash' | 'none';

export type TranslationOutputMode =
  | 'translated'
  | 'original'
  | 'bilingual_orig_top'
  | 'bilingual_trans_top';

export interface SubtitleFormatOptions {
  maxLines: number;
  widthMode: WidthMode;
  maxWidthPerLine: number;
  balancedWrap: boolean;
  keepTrailingPeriod: boolean;
  maxDurationMs: number;
  minDurationMs: number;
  maxPauseGapMs: number;
  minGapMs: number;
  leadInMs: number;
  leadOutMs: number;
  globalOffsetMs: number;
  enableSpeakerBreak: boolean;
  speakerLabelFormat: SpeakerLabelFormat;
  speakerNames: Record<string, string>;
  translationOutputMode: TranslationOutputMode;
}

export interface SubtitleCue {
  id: string;
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  lines: string[];
  speaker?: string;
  language?: string;
  originalText?: string;
  translatedText?: string;
  cps: number;
  isEdited?: boolean;
}

export interface HistoryRecord {
  id: string;
  createdAt: number;
  filename: string;
  sourceType: 'file' | 'url' | 'json' | 'demo';
  audioUrl?: string;
  durationSec?: number;
  sonioxUsage?: {
    audioDurationMs: number;
    estimatedCostUsd?: number;
    actualCostUsd?: string;
  };
  model: string;
  languageHints: string[];
  hasSpeakerDiarization: boolean;
  hasTranslation: boolean;
  translationConfig?: TranslationConfig;
  tokens: SonioxToken[];
  rawText: string;
  formatOptions?: SubtitleFormatOptions;
  editedCues?: SubtitleCue[] | null;
}

export interface PendingJob {
  transcriptionId: string;
  fileId?: string;
  filename: string;
  sourceType: 'file' | 'url';
  audioUrl?: string;
  durationSec?: number;
  estimatedContextTokens?: number;
  usageReferenceId?: string;
  createdAt: number;
  model: string;
  languageHints: string[];
  hasSpeakerDiarization: boolean;
  hasTranslation: boolean;
  translationConfig: TranslationConfig;
  autoCleanup: boolean;
}

export type PipelineStage =
  | 'idle'
  | 'extracting'
  | 'uploading'
  | 'creating'
  | 'polling'
  | 'fetching'
  | 'cleaning'
  | 'done'
  | 'error';

export const DEFAULT_FORMAT_OPTIONS: SubtitleFormatOptions = {
  maxLines: 2,
  widthMode: 'visual',
  maxWidthPerLine: 42,
  balancedWrap: true,
  keepTrailingPeriod: true,
  maxDurationMs: 6000,
  minDurationMs: 800,
  maxPauseGapMs: 700,
  minGapMs: 40,
  leadInMs: 0,
  leadOutMs: 120,
  globalOffsetMs: 0,
  enableSpeakerBreak: true,
  speakerLabelFormat: 'bracket',
  speakerNames: {},
  translationOutputMode: 'translated',
};

export const DEFAULT_TRANSCRIPTION_CONFIG: TranscriptionRequestConfig = {
  model: 'stt-async-v6',
  enable_speaker_diarization: false,
  enable_language_identification: true,
  language_hints: [],
  language_hints_strict: false,
  translation: { type: 'none' },
  context: {
    general: [],
    text: '',
    terms: [],
    translation_terms: [],
  },
  client_reference_id: '',
  autoCleanup: true,
};

export const FALLBACK_ASYNC_MODELS: SonioxModel[] = [
  {
    id: 'stt-async-v6',
    name: 'Soniox Async v6 (최신 권장)',
    description: '최고 정밀도 다국어 비동기 STT & 번역 모델',
  },
  {
    id: 'stt-async-v5',
    name: 'Soniox Async v5',
    description: '이전 세대 비동기 STT 모델',
  },
  {
    id: 'stt-async-v4',
    name: 'Soniox Async v4',
    description: '레거시 비동기 STT 모델',
  },
];
