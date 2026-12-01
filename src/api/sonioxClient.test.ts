import { describe, expect, it } from 'vitest';
import {
  buildStructuredContextPayload,
  DEFAULT_SONIOX_BASE_URL,
  estimateContextTokens,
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
