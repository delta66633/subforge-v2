import { Clock, Languages, Trash2, Users, X, FolderOpen } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatSonioxUsage } from '../lib/sonioxUsage';

export function HistoryDrawer() {
  const { historyOpen, setHistoryOpen, historyList, openProject, removeHistoryItem } =
    useAppStore();

  if (!historyOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      onClick={() => setHistoryOpen(false)}
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold">로컬 작업 히스토리</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                IndexedDB에 캐싱된 원본 토큰 — API 재호출 없이 복원
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {historyList.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              저장된 작업 히스토리가 아직 없습니다.
            </div>
          ) : (
            historyList.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors bg-slate-50/50 dark:bg-slate-950/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      openProject(item, {
                        objectUrl: item.audioUrl ?? null,
                        isAudioOnly: false,
                      });
                      setHistoryOpen(false);
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="font-semibold text-sm truncate text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400">
                      {item.filename}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                      <span>·</span>
                      <span className="font-mono">{item.model}</span>
                      <span>·</span>
                      <span>토큰 {item.tokens.length.toLocaleString()}개</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 empty:hidden">
                      {formatSonioxUsage(item.sonioxUsage, item.sourceType)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.hasSpeakerDiarization && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 px-1.5 py-0.5 text-[10px] font-medium">
                          <Users className="w-3 h-3" /> 화자 분리
                        </span>
                      )}
                      {item.hasTranslation && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-medium">
                          <Languages className="w-3 h-3" /> 번역 포함
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        openProject(item, {
                          objectUrl: item.audioUrl ?? null,
                          isAudioOnly: false,
                        });
                        setHistoryOpen(false);
                      }}
                      className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                      title="불러오기"
                    >
                      <FolderOpen className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeHistoryItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 text-[11px] text-slate-400">
          브라우저 용량 절약을 위해 영상 파일 원본은 저장되지 않으며, 복원 후 플레이어에서 영상을
          다시 연결할 수 있습니다.
        </div>
      </div>
    </div>
  );
}
