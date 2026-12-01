import type { HistoryRecord, SonioxToken } from '../types/soniox';
import { formatDurationHuman } from './audioExtractor';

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

  // Public Soniox async pricing: https://soniox.com/pricing
  const audioTokens = (audioDurationMs / 3_600_000) * 30_000;
  const outputChars = tokens.reduce(
    (count, { text }) => text === '<end>' || text === '<fin>' ? count : count + [...text].length,
    0,
  );
  const outputTokens = outputChars * 0.3;
  const estimatedCostUsd = (audioTokens * 1.50 + (estimatedContextTokens + outputTokens) * 3.50)
    / 1_000_000;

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
    : usage.estimatedCostUsd < 0.0001
      ? '예상 비용 US$0.0001 미만'
      : `예상 비용 US$${usage.estimatedCostUsd.toFixed(4)}`;

  const actual = usage.actualCostUsd?.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  const costs = actual === undefined
    ? (estimate ?? '비용 정보 없음')
    : [`실제 사용료 US$${actual}`, estimate].filter(Boolean).join(' · ');

  return `처리한 오디오 ${duration} · ${costs}`;
}
