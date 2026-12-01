import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Languages,
  Plus,
  Search,
  Settings2,
  Trash2,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getLanguageLabel, SONIOX_LANGUAGES } from '../lib/languages';
import { estimateContextTokens } from '../api/sonioxClient';

function LanguageSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  label: string;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SONIOX_LANGUAGES;
    return SONIOX_LANGUAGES.filter(
      (l) =>
        l.code.toLowerCase().includes(q) ||
        l.name.toLowerCase().includes(q) ||
        l.koreanName.toLowerCase().includes(q)
    );
  }, [search]);

  return (
    <div className="relative">
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
        {label}
      </label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-left hover:border-indigo-400"
      >
        <span className="truncate">{getLanguageLabel(value)}</span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="언어 검색 (예: 한국어, en, ja)..."
              autoFocus
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
          <div className="max-h-48 overflow-y-auto py-1">
            {filtered.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  onChange(lang.code);
                  setOpen(false);
                  setSearch('');
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-indigo-50 dark:hover:bg-indigo-950/50 ${
                  lang.code === value
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 font-semibold text-indigo-600 dark:text-indigo-400'
                    : ''
                }`}
              >
                <span>
                  {lang.koreanName} <span className="text-slate-400">({lang.name})</span>
                </span>
                <span className="font-mono text-[11px] text-slate-400">{lang.code}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SonioxConfigPanel() {
  const {
    transcriptionConfig: cfg,
    availableModels,
    updateTranscriptionConfig,
    updateContextConfig,
  } = useAppStore();

  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [hintSearch, setHintSearch] = useState('');
  const [hintDropdownOpen, setHintDropdownOpen] = useState(false);
  const [termsInput, setTermsInput] = useState('');

  const filteredHints = useMemo(() => {
    const q = hintSearch.trim().toLowerCase();
    return SONIOX_LANGUAGES.filter(
      (l) =>
        !cfg.language_hints.includes(l.code) &&
        (!q ||
          l.code.toLowerCase().includes(q) ||
          l.name.toLowerCase().includes(q) ||
          l.koreanName.toLowerCase().includes(q))
    );
  }, [hintSearch, cfg.language_hints]);

  const estimatedTokens = useMemo(() => estimateContextTokens(cfg.context), [cfg.context]);

  function addLanguageHint(code: string) {
    if (!cfg.language_hints.includes(code)) {
      updateTranscriptionConfig({ language_hints: [...cfg.language_hints, code] });
    }
    setHintSearch('');
    setHintDropdownOpen(false);
  }

  function removeLanguageHint(code: string) {
    const next = cfg.language_hints.filter((c) => c !== code);
    updateTranscriptionConfig({
      language_hints: next,
      language_hints_strict: next.length === 0 ? false : cfg.language_hints_strict,
    });
  }

  function commitTermsInput() {
    const parsed = termsInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) return;
    const merged = Array.from(new Set([...cfg.context.terms, ...parsed]));
    updateContextConfig({ terms: merged });
    setTermsInput('');
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      {/* Left Card: Basic Soniox Settings */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Languages className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold">기본 Soniox 설정</h3>
        </div>

        {/* Speaker Diarization */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-950/40">
          <div className="flex items-start gap-2.5">
            <Users className="w-4 h-4 mt-0.5 text-indigo-500 shrink-0" />
            <div>
              <div className="text-sm font-medium">화자 분리 (Speaker Diarization)</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                대화·인터뷰 영상에서 화자별 ID 자동 구분 (추가 과금 없음)
              </div>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={cfg.enable_speaker_diarization}
              onChange={(e) =>
                updateTranscriptionConfig({ enable_speaker_diarization: e.target.checked })
              }
              className="sr-only peer"
            />
            <div className="w-10 h-5.5 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:bg-indigo-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4.5 after:h-4.5 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-4.5" />
          </label>
        </div>

        {/* Translation Mode */}
        <div className="space-y-3">
          <label className="block text-sm font-medium">자막 번역 (Translation)</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'none', label: '번역 안 함' },
              { id: 'one_way', label: '단방향 번역' },
              { id: 'two_way', label: '양방향 번역' },
            ].map((item) => {
              const active = cfg.translation.type === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'none') {
                      updateTranscriptionConfig({ translation: { type: 'none' } });
                    } else if (item.id === 'one_way') {
                      updateTranscriptionConfig({
                        translation: { type: 'one_way', target_language: 'ko' },
                      });
                    } else {
                      updateTranscriptionConfig({
                        translation: { type: 'two_way', language_a: 'en', language_b: 'ko' },
                      });
                    }
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {cfg.translation.type === 'one_way' && (
            <LanguageSelect
              label="타겟 번역 언어 (모든 발화를 이 언어로 번역)"
              value={cfg.translation.target_language}
              onChange={(code) =>
                updateTranscriptionConfig({
                  translation: { type: 'one_way', target_language: code },
                })
              }
            />
          )}

          {cfg.translation.type === 'two_way' && (
            <div className="grid grid-cols-2 gap-3">
              <LanguageSelect
                label="언어 A"
                value={cfg.translation.language_a}
                onChange={(code) =>
                  updateTranscriptionConfig({
                    translation: {
                      type: 'two_way',
                      language_a: code,
                      language_b:
                        cfg.translation.type === 'two_way' ? cfg.translation.language_b : 'ko',
                    },
                  })
                }
              />
              <LanguageSelect
                label="언어 B"
                value={cfg.translation.language_b}
                onChange={(code) =>
                  updateTranscriptionConfig({
                    translation: {
                      type: 'two_way',
                      language_a:
                        cfg.translation.type === 'two_way' ? cfg.translation.language_a : 'en',
                      language_b: code,
                    },
                  })
                }
              />
            </div>
          )}
        </div>

        {/* Language Hints */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium">음성 언어 힌트 (Language Hints)</label>
            <span className="text-[11px] text-slate-400">비워두면 60+개 언어 자동 감지</span>
          </div>
          <div className="relative">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 min-h-[42px]">
              {cfg.language_hints.map((code) => (
                <span
                  key={code}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 text-xs font-medium"
                >
                  {getLanguageLabel(code)}
                  <button
                    type="button"
                    onClick={() => removeLanguageHint(code)}
                    className="hover:text-rose-500"
                    aria-label={`${code} 제거`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={hintSearch}
                onFocus={() => setHintDropdownOpen(true)}
                onBlur={() => window.setTimeout(() => setHintDropdownOpen(false), 180)}
                onChange={(e) => {
                  setHintSearch(e.target.value);
                  setHintDropdownOpen(true);
                }}
                placeholder={
                  cfg.language_hints.length === 0 ? '예상 언어 추가 (예: ko, en, ja)...' : '추가...'
                }
                className="flex-1 min-w-[120px] bg-transparent text-xs focus:outline-none py-0.5"
              />
            </div>
            {hintDropdownOpen && filteredHints.length > 0 && (
              <div className="absolute z-20 mt-1 w-full max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1">
                {filteredHints.slice(0, 20).map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addLanguageHint(lang.code);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                  >
                    <span>
                      {lang.koreanName} <span className="text-slate-400">({lang.name})</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{lang.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Card: Advanced API Settings Accordion */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          className="w-full flex items-center justify-between p-5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-semibold">고급 API 설정</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                모델({cfg.model}), 컨텍스트/용어집, 엄격 힌트, Auto-Cleanup
              </p>
            </div>
          </div>
          {advancedOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {advancedOpen && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-5">
            {/* Model Selection */}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Async STT 모델
              </label>
              <select
                value={cfg.model}
                onChange={(e) => updateTranscriptionConfig({ model: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                    {m.name && m.name !== m.id ? ` — ${m.name}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Boolean Flags */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs cursor-pointer">
                <div>
                  <div className="font-medium">언어 감지 포함</div>
                  <div className="text-slate-400">enable_language_identification</div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.enable_language_identification}
                  onChange={(e) =>
                    updateTranscriptionConfig({
                      enable_language_identification: e.target.checked,
                    })
                  }
                  className="accent-indigo-600 w-4 h-4"
                />
              </label>

              <label
                className={`flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs ${
                  cfg.language_hints.length === 0
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <div>
                  <div className="font-medium">엄격 언어 힌트</div>
                  <div className="text-slate-400">language_hints_strict</div>
                </div>
                <input
                  type="checkbox"
                  disabled={cfg.language_hints.length === 0}
                  checked={cfg.language_hints_strict}
                  onChange={(e) =>
                    updateTranscriptionConfig({ language_hints_strict: e.target.checked })
                  }
                  className="accent-indigo-600 w-4 h-4"
                />
              </label>
            </div>

            {/* Structured Context */}
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-slate-950/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">컨텍스트 & 전문 용어집 (context)</span>
                <span
                  className={`text-[11px] font-mono ${
                    estimatedTokens > 8000
                      ? 'text-rose-600 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  약 {estimatedTokens.toLocaleString()} / 8,000 tokens
                </span>
              </div>

              {estimatedTokens > 8000 && (
                <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  컨텍스트 예상 토큰 수가 Soniox 한도(8,000)를 초과했습니다.
                </div>
              )}

              {/* General KV */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>일반 메타데이터 (general)</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateContextConfig({
                        general: [...cfg.context.general, { key: '', value: '' }],
                      })
                    }
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <Plus className="w-3 h-3" /> 행 추가
                  </button>
                </div>
                {cfg.context.general.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={row.key}
                      onChange={(e) => {
                        const next = cfg.context.general.map((g, i) =>
                          i === idx ? { ...g, key: e.target.value } : g
                        );
                        updateContextConfig({ general: next });
                      }}
                      placeholder="키 (예: domain)"
                      className="w-1/3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) => {
                        const next = cfg.context.general.map((g, i) =>
                          i === idx ? { ...g, value: e.target.value } : g
                        );
                        updateContextConfig({ general: next });
                      }}
                      placeholder="값 (예: AI 컨퍼런스)"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateContextConfig({
                          general: cfg.context.general.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Background text */}
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  배경 텍스트 / 시놉시스 (text)
                </label>
                <textarea
                  rows={2}
                  value={cfg.context.text}
                  onChange={(e) => updateContextConfig({ text: e.target.value })}
                  placeholder="영상 대본 요약, 발표 자료 배경 설명 등을 입력하면 고유명사 인식률이 높아집니다."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              {/* Terms */}
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-600 dark:text-slate-400">
                  전문 용어 / 고유명사 (terms — 쉼표 또는 Enter로 추가)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={termsInput}
                    onChange={(e) => setTermsInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitTermsInput();
                      }
                    }}
                    placeholder="예: Soniox, Claude, 쿠버네티스"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={commitTermsInput}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    추가
                  </button>
                </div>
                {cfg.context.terms.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {cfg.context.terms.map((term) => (
                      <span
                        key={term}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[11px]"
                      >
                        {term}
                        <button
                          type="button"
                          onClick={() =>
                            updateContextConfig({
                              terms: cfg.context.terms.filter((t) => t !== term),
                            })
                          }
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Translation Terms */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>번역 용어집 (translation_terms)</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateContextConfig({
                        translation_terms: [
                          ...cfg.context.translation_terms,
                          { source: '', target: '' },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <Plus className="w-3 h-3" /> 매핑 추가
                  </button>
                </div>
                {cfg.context.translation_terms.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={row.source}
                      onChange={(e) => {
                        const next = cfg.context.translation_terms.map((t, i) =>
                          i === idx ? { ...t, source: e.target.value } : t
                        );
                        updateContextConfig({ translation_terms: next });
                      }}
                      placeholder="원어 (예: Soniox)"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <span className="text-xs text-slate-400">→</span>
                    <input
                      type="text"
                      value={row.target}
                      onChange={(e) => {
                        const next = cfg.context.translation_terms.map((t, i) =>
                          i === idx ? { ...t, target: e.target.value } : t
                        );
                        updateContextConfig({ translation_terms: next });
                      }}
                      placeholder="고정 번역어 (예: 소니옥스)"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateContextConfig({
                          translation_terms: cfg.context.translation_terms.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Client Reference ID & Auto-Cleanup */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  추적 ID 접두사 (client_reference_id)
                </label>
                <input
                  type="text"
                  maxLength={219}
                  value={cfg.client_reference_id}
                  onChange={(e) =>
                    updateTranscriptionConfig({ client_reference_id: e.target.value })
                  }
                  placeholder="선택 입력 · 작업마다 고유 ID가 뒤에 붙습니다"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 text-xs cursor-pointer">
                <div>
                  <div className="font-medium">완료 후 서버 자동 삭제</div>
                  <div className="text-slate-400">Auto-Cleanup (권장)</div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.autoCleanup}
                  onChange={(e) => updateTranscriptionConfig({ autoCleanup: e.target.checked })}
                  className="accent-indigo-600 w-4 h-4"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
