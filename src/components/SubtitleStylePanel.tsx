import { RotateCcw, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { TranslationOutputMode } from '../types/soniox';

const PRESETS = [
  {
    id: 'standard',
    label: '표준 (YouTube/OTT)',
    desc: '2줄 · 42u',
    patch: {
      maxLines: 2,
      widthMode: 'visual' as const,
      maxWidthPerLine: 42,
      balancedWrap: true,
      maxDurationMs: 6000,
    },
  },
  {
    id: 'shorts',
    label: '쇼츠·릴스',
    desc: '1줄 · 24u',
    patch: {
      maxLines: 1,
      widthMode: 'visual' as const,
      maxWidthPerLine: 24,
      balancedWrap: true,
      maxDurationMs: 3500,
    },
  },
  {
    id: 'lecture',
    label: '강의·기록',
    desc: '3줄 · 56u',
    patch: {
      maxLines: 3,
      widthMode: 'visual' as const,
      maxWidthPerLine: 56,
      balancedWrap: true,
      maxDurationMs: 8000,
    },
  },
];

export function SubtitleStylePanel() {
  const { activeRecord, formatOptions: opt, updateFormatOptions, resetFormatOptions } =
    useAppStore();

  const hasTranslation = Boolean(activeRecord?.hasTranslation);

  return (
    <div className="space-y-4 text-xs">
      {/* Live reformat note + Reset */}
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-medium">
          <Sparkles className="w-3.5 h-3.5" />
          API 재호출 없이 즉시 실시간 반영
        </div>
        <button
          type="button"
          onClick={resetFormatOptions}
          className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          <RotateCcw className="w-3 h-3" />
          기본값
        </button>
      </div>

      {/* 1-Click Presets */}
      <div>
        <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">자막 프리셋</div>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((p) => {
            const active =
              opt.maxLines === p.patch.maxLines &&
              opt.maxWidthPerLine === p.patch.maxWidthPerLine &&
              opt.widthMode === p.patch.widthMode;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => updateFormatOptions(p.patch)}
                className={`rounded-xl border p-2 text-left transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="font-semibold leading-tight">{p.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{p.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Translation Output Mode (when translation exists) */}
      {hasTranslation && (
        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            번역 출력 모드
          </label>
          <select
            value={opt.translationOutputMode}
            onChange={(e) =>
              updateFormatOptions({
                translationOutputMode: e.target.value as TranslationOutputMode,
              })
            }
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
          >
            <option value="translated">번역문만 출력</option>
            <option value="original">원문만 출력</option>
            <option value="bilingual_orig_top">이중언어 (원문 위 + 번역 아래)</option>
            <option value="bilingual_trans_top">이중언어 (번역 위 + 원문 아래)</option>
          </select>
        </div>
      )}

      {/* Max Lines & Width Mode */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">표시 줄 수</div>
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => updateFormatOptions({ maxLines: n })}
                className={`rounded-lg border py-1.5 font-semibold transition-colors ${
                  opt.maxLines === n
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {n}줄
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">길이 제한 방식</div>
          <select
            value={opt.widthMode}
            onChange={(e) => {
              const mode = e.target.value as 'visual' | 'chars';
              updateFormatOptions({
                widthMode: mode,
                maxWidthPerLine: mode === 'visual' ? 42 : 20,
              });
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
          >
            <option value="visual">시각 폭 (CJK=2, 영문=1)</option>
            <option value="chars">단순 글자 수</option>
          </select>
        </div>
      </div>

      {/* Max Width Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            줄당 최대 길이 ({opt.widthMode === 'visual' ? '시각 폭' : '글자 수'})
          </span>
          <div className="flex items-center gap-1.5">
            {opt.widthMode === 'chars' && (
              <>
                <button
                  type="button"
                  onClick={() => updateFormatOptions({ maxWidthPerLine: 20 })}
                  className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-[10px] hover:bg-indigo-100 dark:hover:bg-indigo-950"
                >
                  한글 20자
                </button>
                <button
                  type="button"
                  onClick={() => updateFormatOptions({ maxWidthPerLine: 42 })}
                  className="rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-[10px] hover:bg-indigo-100 dark:hover:bg-indigo-950"
                >
                  영문 42자
                </button>
              </>
            )}
            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
              {opt.maxWidthPerLine}
              {opt.widthMode === 'visual'
                ? `u (한글 ~${Math.floor(opt.maxWidthPerLine / 2)}자)`
                : '자'}
            </span>
          </div>
        </div>
        <input
          type="range"
          min={10}
          max={80}
          step={1}
          value={opt.maxWidthPerLine}
          onChange={(e) => updateFormatOptions({ maxWidthPerLine: Number(e.target.value) })}
          className="w-full accent-indigo-600"
        />
      </div>

      {/* Toggles: Balanced Wrap & Trailing Period */}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 cursor-pointer">
          <span className="font-medium">균형 줄바꿈</span>
          <input
            type="checkbox"
            checked={opt.balancedWrap}
            onChange={(e) => updateFormatOptions({ balancedWrap: e.target.checked })}
            className="accent-indigo-600"
          />
        </label>
        <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 cursor-pointer">
          <span className="font-medium">끝 마침표 유지</span>
          <input
            type="checkbox"
            checked={opt.keepTrailingPeriod}
            onChange={(e) => updateFormatOptions({ keepTrailingPeriod: e.target.checked })}
            className="accent-indigo-600"
          />
        </label>
      </div>

      {/* Timing Sliders */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="font-semibold text-slate-700 dark:text-slate-300">타이밍 & 싱크 미세 보정</div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">최대 표시 시간</span>
              <span className="font-mono">{(opt.maxDurationMs / 1000).toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={2000}
              max={10000}
              step={200}
              value={opt.maxDurationMs}
              onChange={(e) => updateFormatOptions({ maxDurationMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">최소 표시 시간</span>
              <span className="font-mono">{(opt.minDurationMs / 1000).toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={300}
              max={2000}
              step={100}
              value={opt.minDurationMs}
              onChange={(e) => updateFormatOptions({ minDurationMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">호흡 분할 간격</span>
              <span className="font-mono">{opt.maxPauseGapMs}ms</span>
            </div>
            <input
              type="range"
              min={200}
              max={2000}
              step={50}
              value={opt.maxPauseGapMs}
              onChange={(e) => updateFormatOptions({ maxPauseGapMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">최소 큐 간격 (minGap)</span>
              <span className="font-mono">{opt.minGapMs}ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              step={10}
              value={opt.minGapMs}
              onChange={(e) => updateFormatOptions({ minGapMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">미리 띄우기 (leadIn)</span>
              <span className="font-mono">{opt.leadInMs}ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={300}
              step={10}
              value={opt.leadInMs}
              onChange={(e) => updateFormatOptions({ leadInMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-slate-500">잔상 연장 (leadOut)</span>
              <span className="font-mono">{opt.leadOutMs}ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={500}
              step={20}
              value={opt.leadOutMs}
              onChange={(e) => updateFormatOptions({ leadOutMs: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        {/* Global Offset */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-slate-500">전체 싱크 오프셋 (globalOffset)</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold">
                {opt.globalOffsetMs > 0 ? `+${opt.globalOffsetMs}` : opt.globalOffsetMs}ms
              </span>
              {opt.globalOffsetMs !== 0 && (
                <button
                  type="button"
                  onClick={() => updateFormatOptions({ globalOffsetMs: 0 })}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  0ms
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={-5000}
            max={5000}
            step={50}
            value={opt.globalOffsetMs}
            onChange={(e) => updateFormatOptions({ globalOffsetMs: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>
      </div>
    </div>
  );
}
