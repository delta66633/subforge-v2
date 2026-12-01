import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertTriangle,
  ArrowDownToLine,
  Merge,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatSrtTimestamp, parseTimestampToMs } from '../lib/srtFormatter';
import { extractSpeakers, getTextVisualWidth } from '../lib/subtitleEngine';
import type { SubtitleCue } from '../types/soniox';

interface CueCardProps {
  cue: SubtitleCue;
  isActive: boolean;
  isLast: boolean;
  maxWidthPerLine: number;
  widthMode: 'visual' | 'chars';
  speakerNames: Record<string, string>;
  onSeek: (ms: number) => void;
  onUpdateText: (id: string, text: string) => void;
  onUpdateTiming: (id: string, startMs: number, endMs: number) => void;
  onMergeNext: (id: string) => void;
  onSplitAt: (id: string, pos: number) => void;
  onDelete: (id: string) => void;
}

function CueCard({
  cue,
  isActive,
  isLast,
  maxWidthPerLine,
  widthMode,
  speakerNames,
  onSeek,
  onUpdateText,
  onUpdateTiming,
  onMergeNext,
  onSplitAt,
  onDelete,
}: CueCardProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [editingStart, setEditingStart] = useState(false);
  const [editingEnd, setEditingEnd] = useState(false);
  const [startDraft, setStartDraft] = useState('');
  const [endDraft, setEndDraft] = useState('');

  const durationSec = ((cue.endMs - cue.startMs) / 1000).toFixed(2);
  const highCps = cue.cps > 20;
  const lineWidths = cue.lines.map((l) => getTextVisualWidth(l, widthMode));
  const speakerLabel = cue.speaker
    ? speakerNames[cue.speaker]?.trim() || `화자 ${cue.speaker}`
    : null;

  function commitStart() {
    const parsed = parseTimestampToMs(startDraft);
    if (parsed !== null && parsed < cue.endMs) {
      onUpdateTiming(cue.id, parsed, cue.endMs);
    }
    setEditingStart(false);
  }

  function commitEnd() {
    const parsed = parseTimestampToMs(endDraft);
    if (parsed !== null && parsed > cue.startMs) {
      onUpdateTiming(cue.id, cue.startMs, parsed);
    }
    setEditingEnd(false);
  }

  return (
    <div
      className={`rounded-xl border p-3 transition-colors ${
        isActive
          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-indigo-500/30'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {/* Cue number & Seek button */}
          <button
            type="button"
            onClick={() => onSeek(cue.startMs)}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono font-semibold transition-colors ${
              isActive
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 hover:text-indigo-600'
            }`}
            title="이 자막 시작 지점으로 영상 이동"
          >
            <Play className="w-2.5 h-2.5 fill-current" />#{cue.index}
          </button>

          {/* Start Timestamp + ±100ms */}
          <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden font-mono">
            <button
              type="button"
              onClick={() => onUpdateTiming(cue.id, Math.max(0, cue.startMs - 100), cue.endMs)}
              className="px-1 py-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="시작 -100ms"
            >
              -
            </button>
            {editingStart ? (
              <input
                type="text"
                value={startDraft}
                autoFocus
                onChange={(e) => setStartDraft(e.target.value)}
                onBlur={commitStart}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitStart();
                  if (e.key === 'Escape') setEditingStart(false);
                }}
                className="w-24 bg-white dark:bg-slate-900 px-1 text-[11px] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStartDraft(formatSrtTimestamp(cue.startMs));
                  setEditingStart(true);
                }}
                className="px-1.5 py-0.5 text-slate-700 dark:text-slate-300 hover:text-indigo-600"
                title="클릭하여 시작 시간 직접 수정"
              >
                {formatSrtTimestamp(cue.startMs)}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateTiming(cue.id, Math.min(cue.endMs - 100, cue.startMs + 100), cue.endMs)
              }
              className="px-1 py-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="시작 +100ms"
            >
              +
            </button>
          </div>

          <span className="text-slate-400">→</span>

          {/* End Timestamp + ±100ms */}
          <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden font-mono">
            <button
              type="button"
              onClick={() =>
                onUpdateTiming(cue.id, cue.startMs, Math.max(cue.startMs + 100, cue.endMs - 100))
              }
              className="px-1 py-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="종료 -100ms"
            >
              -
            </button>
            {editingEnd ? (
              <input
                type="text"
                value={endDraft}
                autoFocus
                onChange={(e) => setEndDraft(e.target.value)}
                onBlur={commitEnd}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEnd();
                  if (e.key === 'Escape') setEditingEnd(false);
                }}
                className="w-24 bg-white dark:bg-slate-900 px-1 text-[11px] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEndDraft(formatSrtTimestamp(cue.endMs));
                  setEditingEnd(true);
                }}
                className="px-1.5 py-0.5 text-slate-700 dark:text-slate-300 hover:text-indigo-600"
                title="클릭하여 종료 시간 직접 수정"
              >
                {formatSrtTimestamp(cue.endMs)}
              </button>
            )}
            <button
              type="button"
              onClick={() => onUpdateTiming(cue.id, cue.startMs, cue.endMs + 100)}
              className="px-1 py-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              title="종료 +100ms"
            >
              +
            </button>
          </div>

          <span className="text-slate-400 font-mono">{durationSec}s</span>

          {/* CPS Badge */}
          <span
            className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono font-medium ${
              highCps
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
            title={
              highCps
                ? '초당 20자 초과: 시청자가 읽기 빠를 수 있습니다'
                : '초당 글자 수 (Characters Per Second)'
            }
          >
            {highCps && <AlertTriangle className="w-2.5 h-2.5" />}
            {cue.cps} CPS
          </span>

          {/* Speaker Badge */}
          {speakerLabel && (
            <span className="rounded-md bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 px-1.5 py-0.5 font-medium">
              {speakerLabel}
            </span>
          )}

          {cue.isEdited && (
            <span className="rounded-md bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 text-[10px]">
              편집됨
            </span>
          )}
        </div>

        {/* Row Action Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              const pos = textareaRef.current?.selectionStart ?? Math.floor(cue.text.length / 2);
              onSplitAt(cue.id, pos);
            }}
            className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="현재 커서 위치에서 큐 분할 (Split)"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          {!isLast && (
            <button
              type="button"
              onClick={() => onMergeNext(cue.id)}
              className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="다음 큐와 병합 (Merge)"
            >
              <Merge className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(cue.id)}
            className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="큐 삭제"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Editable Subtitle Text */}
      <textarea
        ref={textareaRef}
        rows={Math.max(1, Math.min(4, cue.lines.length))}
        value={cue.text}
        onChange={(e) => onUpdateText(cue.id, e.target.value)}
        onClick={() => onSeek(cue.startMs)}
        className="w-full resize-none rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 bg-slate-50/70 dark:bg-slate-950/60 px-2.5 py-1.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
      />

      {/* Line Width Indicators */}
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
        {lineWidths.map((w, i) => (
          <span
            key={i}
            className={
              w > maxWidthPerLine ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''
            }
          >
            L{i + 1}: {w}/{maxWidthPerLine}
            {widthMode === 'visual' ? 'u' : 'c'}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SubtitleEditorList() {
  const {
    activeRecord,
    autoCues,
    editedCues,
    formatOptions,
    currentTimeMs,
    requestSeek,
    updateCueText,
    updateCueTiming,
    mergeCueWithNext,
    splitCueAt,
    deleteCue,
    resetManualEdits,
  } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const [onlyHighCps, setOnlyHighCps] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  const parentRef = useRef<HTMLDivElement | null>(null);
  const cues = editedCues ?? autoCues;

  const speakers = useMemo(
    () => extractSpeakers(activeRecord?.tokens ?? []),
    [activeRecord?.tokens]
  );

  const filteredCues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cues.filter((c) => {
      if (speakerFilter !== 'all' && c.speaker !== speakerFilter) return false;
      if (onlyHighCps && c.cps <= 20) return false;
      if (q && !c.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cues, searchQuery, speakerFilter, onlyHighCps]);

  const activeIndex = useMemo(() => {
    for (let i = 0; i < filteredCues.length; i++) {
      const c = filteredCues[i];
      if (currentTimeMs >= c.startMs && currentTimeMs <= c.endMs) {
        return i;
      }
      if (c.startMs > currentTimeMs) break;
    }
    return -1;
  }, [filteredCues, currentTimeMs]);

  const highCpsCount = useMemo(() => cues.filter((c) => c.cps > 20).length, [cues]);
  const avgCps = useMemo(() => {
    if (cues.length === 0) return 0;
    const sum = cues.reduce((a, b) => a + b.cps, 0);
    return Math.round((sum / cues.length) * 10) / 10;
  }, [cues]);

  const virtualizer = useVirtualizer({
    count: filteredCues.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 138,
    overscan: 8,
  });

  useEffect(() => {
    if (autoScroll && activeIndex >= 0) {
      virtualizer.scrollToIndex(activeIndex, { align: 'center', behavior: 'smooth' });
    }
  }, [activeIndex, autoScroll, virtualizer]);

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] min-h-[540px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
      {/* Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="자막 텍스트 검색..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {/* Speaker filter */}
          {speakers.length > 0 && (
            <select
              value={speakerFilter}
              onChange={(e) => setSpeakerFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            >
              <option value="all">전체 화자</option>
              {speakers.map((s) => (
                <option key={s} value={s}>
                  {formatOptions.speakerNames[s]?.trim() || `화자 ${s}`}
                </option>
              ))}
            </select>
          )}

          {/* CPS Warning filter */}
          <button
            type="button"
            onClick={() => setOnlyHighCps((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              onlyHighCps
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            CPS 경고 ({highCpsCount})
          </button>

          {/* Auto Scroll toggle */}
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              autoScroll
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="영상 재생 위치에 맞춰 자동 스크롤"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            자동 스크롤
          </button>
        </div>

        {/* Stats & Reset Manual Edits Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              표시 중 <strong className="text-slate-800 dark:text-slate-200">{filteredCues.length}</strong> / 총{' '}
              {cues.length}개 큐
            </span>
            <span>평균 {avgCps} CPS</span>
          </div>

          {editedCues !== null && (
            <button
              type="button"
              onClick={resetManualEdits}
              className="inline-flex items-center gap-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 px-2 py-0.5 font-medium hover:bg-rose-100 dark:hover:bg-rose-950"
            >
              <RotateCcw className="w-3 h-3" />
              자동 생성 결과로 되돌리기
            </button>
          )}
        </div>
      </div>

      {/* Virtualized Cue List */}
      <div ref={parentRef} className="flex-1 overflow-y-auto p-3">
        {filteredCues.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            조건에 맞는 자막 큐가 없습니다.
          </div>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const cue = filteredCues[virtualRow.index];
              const isLast = cue.index === cues.length;
              return (
                <div
                  key={cue.id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                    paddingBottom: '10px',
                  }}
                >
                  <CueCard
                    cue={cue}
                    isActive={virtualRow.index === activeIndex}
                    isLast={isLast}
                    maxWidthPerLine={formatOptions.maxWidthPerLine}
                    widthMode={formatOptions.widthMode}
                    speakerNames={formatOptions.speakerNames}
                    onSeek={requestSeek}
                    onUpdateText={updateCueText}
                    onUpdateTiming={updateCueTiming}
                    onMergeNext={mergeCueWithNext}
                    onSplitAt={splitCueAt}
                    onDelete={deleteCue}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
