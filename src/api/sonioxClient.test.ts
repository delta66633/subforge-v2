import { describe, expect, it, vi } from 'vitest';
import {
  buildStructuredContextPayload,
  DEFAULT_SONIOX_BASE_URL,
  estimateContextTokens,
  getTranscriptionUsage,
  normalizeBaseUrl,
} from './sonioxClient';

describe('sonioxClient helpers', () => {
  it('normalizes base URL and trims trailing slashes', () => {
    expect(normalizeBaseUrl('')).toBe(DEFAULT_SONIOX_BASE_URL);
    expect(normalizeBaseUrl('https://proxy.example.com/v1///')).toBe(
      'https://proxy.example.com/v1'
    );
  });

  it('omits empty StructuredContext fields and returns undefined when all empty', () => {
    expect(
      buildStructuredContextPayload({
        general: [{ key: ' ', value: '' }],
        text: '   ',
        terms: ['', '  '],
        translation_terms: [{ source: '', target: 'foo' }],
      })
    ).toBeUndefined();

    expect(
      buildStructuredContextPayload({
        general: [{ key: 'domain', value: 'IT 컨퍼런스' }],
        text: 'AI 에이전트 발표',
        terms: ['Soniox', 'Claude'],
        translation_terms: [{ source: 'Soniox', target: '소니옥스' }],
      })
    ).toEqual({
      general: [{ key: 'domain', value: 'IT 컨퍼런스' }],
      text: 'AI 에이전트 발표',
      terms: ['Soniox', 'Claude'],
      translation_terms: [{ source: 'Soniox', target: '소니옥스' }],
    });
  });

  it('estimates context token count proportionally', () => {
    const tokens = estimateContextTokens({
      general: [{ key: 'topic', value: 'Speech Recognition' }],
      text: 'Soniox async subtitle generation test text',
      terms: ['Soniox'],
      translation_terms: [],
    });
    expect(tokens).toBeGreaterThan(15);
    expect(tokens).toBeLessThan(200);
  });
});

describe('Soniox billed usage', () => {
  const job = {
    transcriptionId: 'transcription-1',
    usageReferenceId: 'subforge-unique-reference',
    createdAt: Date.now(),
    model: 'stt-async-v6',
  };

  it('finds the job across pages and preserves the charged decimal amount', async () => {
    const entry = {
      uuid: 'different-from-transcription-id',
      request_scope: 'api',
      model: job.model,
      input_audio_duration_ms: 30_500,
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({
        usage_logs: [{ ...entry, client_reference_id: 'other-job', cost_usd: '0.99' }],
        next_page_cursor: 'next',
      }))
      .mockResolvedValueOnce(Response.json({
        usage_logs: [{ ...entry, client_reference_id: job.usageReferenceId, cost_usd: '0.0000123450' }],
      }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(getTranscriptionUsage('test', job)).resolves.toEqual({
        actualCostUsd: '0.0000123450',
        audioDurationMs: 30_500,
      });
      expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get('cursor')).toBe('next');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the transcription usable when the key has no usage permission', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ error_type: 'permission_denied' }, { status: 403 }),
    ));
    try {
      await expect(getTranscriptionUsage('test', job)).resolves.toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
