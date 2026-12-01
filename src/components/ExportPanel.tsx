import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Subtitles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  buildExportFilename,
  generateSrt,
  generateTxt,
  generateVtt,
} from '../lib/srtFormatter';

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ExportPanel() {
  const { activeRecord, autoCues, editedCues, formatOptions } = useAppStore();

  const [useBom, setUseBom] = useState(false);
  const [lineEnding, setLineEnding] = useState<'CRLF' | 'LF'>('CRLF');
  const [txtGroupBySpeaker, setTxtGroupBySpeaker] = useState(true);
  const [copied, setCopied] = useState(false);

  const cues = editedCues ?? autoCues;
  const filename = activeRecord?.filename ?? 'subtitle';
  const hasTranslation = Boolean(activeRecord?.hasTranslation);

  const srtFilename = buildExportFilename(
    filename,
    'srt',
    hasTranslation,
    formatOptions.translationOutputMode,
    activeRecord?.translationConfig
  );

  function handleDownloadSrt() {
    if (cues.length === 0) return;
    const content = generateSrt(cues, { bom: useBom, lineEnding });
    triggerDownload(content, srtFilename, 'text/plain;charset=utf-8');
  }

  async function handleCopySrt() {
    if (cues.length === 0) return;
    const content = generateSrt(cues, { bom: false, lineEnding });
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback ignored
    }
  }

  function handleDownloadVtt() {
    if (cues.length === 0) return;
    const name = buildExportFilename(
      filename,
      'vtt',
      hasTranslation,
      formatOptions.translationOutputMode,
      activeRecord?.translationConfig
    );
    triggerDownload(generateVtt(cues), name, 'text/vtt;charset=utf-8');
  }

  function handleDownloadTxt() {
    if (cues.length === 0) return;
    const name = buildExportFilename(
      filename,
      'txt',
      hasTranslation,
      formatOptions.translationOutputMode,
      activeRecord?.translationConfig
    );
    const content = generateTxt(cues, {
      groupBySpeaker: txtGroupBySpeaker,
      speakerNames: formatOptions.speakerNames,
    });
    triggerDownload(content, name, 'text/plain;charset=utf-8');
  }

  function handleDownloadJson() {
    if (!activeRecord) return;
    const name = buildExportFilename(
      filename,
      'json',
      hasTranslation,
      formatOptions.translationOutputMode,
      activeRecord.translationConfig
    );
    const payload = {
      schema: 'soniox-subtitle-studio-v1',
      exportedAt: new Date().toISOString(),
      filename: activeRecord.filename,
      model: activeRecord.model,
      languageHints: activeRecord.languageHints,
      hasSpeakerDiarization: activeRecord.hasSpeakerDiarization,
      hasTranslation: activeRecord.hasTranslation,
      translationConfig: activeRecord.translationConfig,
      formatOptions,
      rawText: activeRecord.rawText,
      tokens: activeRecord.tokens,
    };
    triggerDownload(JSON.stringify(payload, null, 2), name, 'application/json;charset=utf-8');
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Primary SRT Export Box */}
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
            <Subtitles className="w-4 h-4" />
            표준 SubRip (.srt) 내보내기
          </div>
          <span className="font-mono text-[11px] text-slate-500">{cues.length}개 큐</span>
        </div>

        <div className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
          {srtFilename}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 cursor-pointer">
            <span>UTF-8 BOM (Windows)</span>
            <input
              type="checkbox"
              checked={useBom}
              onChange={(e) => setUseBom(e.target.checked)}
              className="accent-indigo-600"
            />
          </label>
          <select
            value={lineEnding}
            onChange={(e) => setLineEnding(e.target.value as 'CRLF' | 'LF')}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
          >
            <option value="CRLF">줄바꿈: CRLF (권장)</option>
            <option value="LF">줄바꿈: LF</option>
          </select>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownloadSrt}
            disabled={cues.length === 0}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white py-2.5 font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            SRT 다운로드
          </button>
          <button
            type="button"
            onClick={handleCopySrt}
            disabled={cues.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2.5 font-medium"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                복사됨
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                복사
              </>
            )}
          </button>
        </div>
      </div>

      {/* Additional Export Formats */}
      <div className="space-y-2">
        <div className="font-semibold text-slate-700 dark:text-slate-300">추가 포맷 내보내기</div>

        <button
          type="button"
          onClick={handleDownloadVtt}
          disabled={cues.length === 0}
          className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <span className="flex items-center gap-2 font-medium">
            <Subtitles className="w-4 h-4 text-sky-500" />
            WebVTT (.vtt) 다운로드
          </span>
          <Download className="w-3.5 h-3.5 text-slate-400" />
        </button>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium">
              <FileText className="w-4 h-4 text-emerald-500" />
              순수 대본 (.txt)
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={txtGroupBySpeaker}
                onChange={(e) => setTxtGroupBySpeaker(e.target.checked)}
                className="accent-indigo-600"
              />
              화자별 대화록 묶기
            </label>
          </div>
          <button
            type="button"
            onClick={handleDownloadTxt}
            disabled={cues.length === 0}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            TXT 다운로드
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownloadJson}
          disabled={!activeRecord}
          className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
        >
          <div className="text-left">
            <div className="flex items-center gap-2 font-medium">
              <FileCode2 className="w-4 h-4 text-amber-500" />
              Soniox Raw Token 백업 (.json)
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              나중에 다시 불러와 API 재호출 없이 자막을 재편집할 수 있습니다
            </div>
          </div>
          <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
