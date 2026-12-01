import type { HistoryRecord, SonioxToken } from '../types/soniox';
import { formatDurationHuman } from './audioExtractor';

// Public Soniox async pricing: https://soniox.com/pricing
function estimateAsyncV6Cost(audioHours: number, inputTextTokens: number, outputTextTokens: number): number {
  return (audioHours * 30_000 * 1.50 + (inputTextTokens + outputTextTokens) * 3.50) / 1_000_000;
}

export function estimateSonioxCostBeforeStart(
  model: string,
  durationSec: number | null,
  estimatedContextTokens: number,
  hasTranslation: boolean,
): number | undefined {
  if (model !== 'stt-async-v6' || durationSec === null || !Number.isFinite(durationSec) || durationSec <= 0) {
    return undefined;
  }

  const audioHours = durationSec / 3600;
  const outputTokens = audioHours * 15_000 * (hasTranslation ? 2 : 1);
  return estimateAsyncV6Cost(audioHours, estimatedContextTokens, outputTokens);
}

export function formatSonioxEstimatedCost(usd: number): string {
  return usd < 0.0001 ? '예상 비용 US$0.0001 미만' : `예상 비용 US$${usd.toFixed(4)}`;
}

export function estimateSonioxUsage(
  model: string,
  audioDurationMs: number | null | undefined,
  tokens: SonioxToken[],
  estimatedContextTokens: number | undefined,
): HistoryRecord['sonioxUsage'] {
  if (audioDurationMs == null || !Number.isFinite(audioDurationMs) || audioDurationMs <= 0) {
    return undefined;
  }

  if (model !== 'stt-async-v6' || estimatedContextTokens === undefined) {
    return { audioDurationMs };
  }

  const outputChars = tokens.reduce(
    (count, { text }) => text === '<end>' || text === '<fin>' ? count : count + [...text].length,
    0,
  );
  const estimatedCostUsd = estimateAsyncV6Cost(
    audioDurationMs / 3_600_000,
    estimatedContextTokens,
    outputChars * 0.3,
  );

  return { audioDurationMs, estimatedCostUsd };
}

export function formatSonioxUsage(
  usage: HistoryRecord['sonioxUsage'],
  sourceType: HistoryRecord['sourceType'],
): string | undefined {
  if (sourceType !== 'file' && sourceType !== 'url') return undefined;
  if (!usage) return 'Soniox 사용량 정보 없음';

  const duration = usage.audioDurationMs < 1000
    ? '1초 미만'
    : formatDurationHuman(usage.audioDurationMs / 1000);
  const estimate = usage.estimatedCostUsd === undefined
    ? undefined
    : formatSonioxEstimatedCost(usage.estimatedCostUsd);

  const actual = usage.actualCostUsd?.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  const costs = actual === undefined
    ? (estimate ?? '비용 정보 없음')
    : [`실제 사용료 US$${actual}`, estimate].filter(Boolean).join(' · ');

  return `처리한 오디오 ${duration} · ${costs}`;
}
