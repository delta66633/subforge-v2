import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { extractSpeakers } from '../lib/subtitleEngine';
import type { SpeakerLabelFormat } from '../types/soniox';

export function SpeakerManagerPanel() {
  const {
    activeRecord,
    formatOptions: opt,
    autoCues,
    editedCues,
    updateFormatOptions,
    setSpeakerName,
  } = useAppStore();

  const speakers = useMemo(
    () => extractSpeakers(activeRecord?.tokens ?? []),
    [activeRecord?.tokens]
  );

  const cues = editedCues ?? autoCues;
  const cueCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of cues) {
      if (c.speaker) map[c.speaker] = (map[c.speaker] ?? 0) + 1;
    }
    return map;
  }, [cues]);

  if (speakers.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
        <Users className="w-7 h-7 mx-auto text-slate-400" />
        <p className="font-medium text-slate-700 dark:text-slate-300">
          감지된 화자 분리 정보가 없습니다
        </p>
        <p>
          새 작업 생성 시 <strong>화자 분리 (Speaker Diarization)</strong> 토글을 켜면 화자별
          라벨 표시 및 이름 일괄 치환 기능을 사용할 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Break on speaker change */}
      <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
        <div>
          <div className="font-medium">화자 변경 시 자막 큐 자동 분리</div>
          <div className="text-[11px] text-slate-400">
            다른 화자가 말하기 시작하면 즉시 새 자막으로 분할
          </div>
        </div>
        <input
          type="checkbox"
          checked={opt.enableSpeakerBreak}
          onChange={(e) => updateFormatOptions({ enableSpeakerBreak: e.target.checked })}
          className="accent-indigo-600 w-4 h-4"
        />
      </label>

      {/* Label Format */}
      <div>
        <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">화자 라벨 포맷</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'bracket', label: '[화자 1] 대사' },
              { id: 'colon', label: '화자 1: 대사' },
              { id: 'dash', label: '- 대사 (대화 대시)' },
              { id: 'none', label: '라벨 표시 안 함' },
            ] as Array<{ id: SpeakerLabelFormat; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => updateFormatOptions({ speakerLabelFormat: f.id })}
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                opt.speakerLabelFormat === f.id
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Rename Inputs */}
      <div className="space-y-2">
        <div className="font-medium text-slate-700 dark:text-slate-300">
          화자 이름 일괄 치환 ({speakers.length}명 감지됨)
        </div>
        <div className="space-y-2">
          {speakers.map((spk) => (
            <div key={spk} className="flex items-center gap-2">
              <span className="w-16 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1.5 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                화자 {spk}
              </span>
              <input
                type="text"
                value={opt.speakerNames[spk] ?? ''}
                onChange={(e) => setSpeakerName(spk, e.target.value)}
                placeholder={`예: 진행자 / 게스트 (${cueCounts[spk] ?? 0}개 큐)`}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
