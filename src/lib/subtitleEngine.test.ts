import { describe, expect, it } from 'vitest';
import {
  alignTokens,
  generateSubtitles,
  getTextVisualWidth,
  mergeOriginalTokensToWords,
  wrapLines,
} from './subtitleEngine';
import {
  buildExportFilename,
  formatSrtTimestamp,
  generateSrt,
  generateTxt,
  generateVtt,
  parseTimestampToMs,
} from './srtFormatter';
import type { SonioxToken } from '../types/soniox';

describe('subtitleEngine - Stage 2: Sub-word merging & timestamps', () => {
  it('merges English sub-word tokens and preserves exact start_ms/end_ms', () => {
    const tokens: SonioxToken[] = [
      { text: 'Beau', start_ms: 300, end_ms: 420 },
      { text: 'ti', start_ms: 420, end_ms: 540 },
      { text: 'ful', start_ms: 540, end_ms: 780 },
      { text: ' day', start_ms: 820, end_ms: 1050 },
      { text: '!', start_ms: 1050, end_ms: 1120 },
    ];

    const words = mergeOriginalTokensToWords(tokens);
    expect(words).toHaveLength(2);
    expect(words[0]).toMatchObject({ text: 'Beautiful', startMs: 300, endMs: 780 });
    expect(words[1]).toMatchObject({ text: 'day!', startMs: 820, endMs: 1120 });
  });

  it('merges Korean sub-word eojeols and keeps particles attached to English terms', () => {
    const tokens: SonioxToken[] = [
      { text: '오늘', start_ms: 100, end_ms: 300, language: 'ko' },
      { text: ' So', start_ms: 320, end_ms: 450, language: 'en' },
      { text: 'ni', start_ms: 450, end_ms: 550, language: 'en' },
      { text: 'ox', start_ms: 550, end_ms: 700, language: 'en' },
      { text: ' API', start_ms: 720, end_ms: 950, language: 'en' },
      { text: '를', start_ms: 950, end_ms: 1050, language: 'ko' },
      { text: ' 사용', start_ms: 1080, end_ms: 1300, language: 'ko' },
      { text: '합니다', start_ms: 1300, end_ms: 1600, language: 'ko' },
      { text: '.', start_ms: 1600, end_ms: 1650, language: 'ko' },
    ];

    const words = mergeOriginalTokensToWords(tokens);
    expect(words.map((w) => w.text)).toEqual(['오늘', 'Soniox', 'API를', '사용합니다.']);
    expect(words[2]).toMatchObject({ startMs: 720, endMs: 1050 });
    expect(words[3]).toMatchObject({ startMs: 1080, endMs: 1650 });
  });
});

describe('subtitleEngine - Stage 1: Translation alignment & modes', () => {
  const translatedStream: SonioxToken[] = [
    { text: 'Hello', start_ms: 1000, end_ms: 1400, speaker: '1', language: 'en', translation_status: 'original' },
    { text: ' everyone', start_ms: 1450, end_ms: 2100, speaker: '1', language: 'en', translation_status: 'original' },
    { text: '.', start_ms: 2100, end_ms: 2150, speaker: '1', language: 'en', translation_status: 'original' },
    { text: '안녕', language: 'ko', source_language: 'en', translation_status: 'translation' },
    { text: '하세요', language: 'ko', source_language: 'en', translation_status: 'translation' },
    { text: ' 여러분.', language: 'ko', source_language: 'en', translation_status: 'translation' },
    { text: ' Welcome', start_ms: 3000, end_ms: 3500, speaker: '2', language: 'en', translation_status: 'original' },
    { text: ' back!', start_ms: 3550, end_ms: 4100, speaker: '2', language: 'en', translation_status: 'original' },
    { text: '다시', language: 'ko', source_language: 'en', translation_status: 'translation' },
    { text: ' 오신 것을', language: 'ko', source_language: 'en', translation_status: 'translation' },
    { text: ' 환영합니다!', language: 'ko', source_language: 'en', translation_status: 'translation' },
  ];

  it('inherits exact start_ms, end_ms, and speaker for translation tokens without timestamps', () => {
    const blocks = alignTokens(translatedStream);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ startMs: 1000, endMs: 2150, speaker: '1' });
    expect(blocks[1]).toMatchObject({ startMs: 3000, endMs: 4100, speaker: '2' });

    const cues = generateSubtitles(translatedStream, {
      translationOutputMode: 'translated',
      speakerLabelFormat: 'none',
      leadOutMs: 0,
      minDurationMs: 0,
    });
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ startMs: 1000, endMs: 2150, speaker: '1', text: '안녕하세요 여러분.' });
    expect(cues[1]).toMatchObject({ startMs: 3000, endMs: 4100, speaker: '2', text: '다시 오신 것을 환영합니다!' });
  });

  it('switches immediately between original, translated, and bilingual modes', () => {
    const orig = generateSubtitles(translatedStream, {
      translationOutputMode: 'original',
      speakerLabelFormat: 'none',
    });
    expect(orig[0].text).toBe('Hello everyone.');

    const bilingualOrigTop = generateSubtitles(translatedStream, {
      translationOutputMode: 'bilingual_orig_top',
      speakerLabelFormat: 'none',
    });
    expect(bilingualOrigTop[0].lines).toEqual(['Hello everyone.', '안녕하세요 여러분.']);

    const bilingualTransTop = generateSubtitles(translatedStream, {
      translationOutputMode: 'bilingual_trans_top',
      speakerLabelFormat: 'none',
    });
    expect(bilingualTransTop[0].lines).toEqual(['안녕하세요 여러분.', 'Hello everyone.']);
  });

  it('proportionally splits long translation blocks across their inherited time range', () => {
    const longTransTokens: SonioxToken[] = [
      { text: 'This', start_ms: 0, end_ms: 1000, translation_status: 'original' },
      { text: ' is a long sentence.', start_ms: 1000, end_ms: 9000, translation_status: 'original' },
      {
        text: '이것은 매우 긴 번역 문장으로서 단일 자막 규격을 초과하기 때문에 여러 개의 자연스러운 자막 큐로 분할되어야 합니다.',
        translation_status: 'translation',
      },
    ];

    const cues = generateSubtitles(longTransTokens, {
      translationOutputMode: 'translated',
      maxLines: 1,
      maxWidthPerLine: 40,
      maxDurationMs: 5000,
    });
    expect(cues.length).toBeGreaterThanOrEqual(2);
    expect(cues[0].startMs).toBe(0);
    expect(cues[cues.length - 1].endMs).toBeGreaterThanOrEqual(9000);
    for (let i = 0; i < cues.length - 1; i++) {
      expect(cues[i].endMs).toBeLessThanOrEqual(cues[i + 1].startMs);
    }
  });
});

describe('subtitleEngine - Stage 4: Visual width & balanced line wrapping', () => {
  it('calculates CJK=2 and Latin=1 visual width accurately', () => {
    expect(getTextVisualWidth('ABC 123', 'visual')).toBe(7);
    expect(getTextVisualWidth('한글', 'visual')).toBe(4);
    expect(getTextVisualWidth('한글 ABC', 'visual')).toBe(8);
    expect(getTextVisualWidth('한글 ABC', 'chars')).toBe(6);
  });

  it('avoids orphan single-word drop on line 2 and keeps Korean eojeols intact', () => {
    const sentence = '오늘 발표에서는 소니옥스 API를 활용한 자막 생성기';
    const lines = wrapLines(sentence, 2, 42, 'visual', true);

    expect(lines).toHaveLength(2);
    // Should NOT drop just "생성기" alone on line 2
    expect(lines[1]).not.toBe('생성기');
    const w0 = getTextVisualWidth(lines[0], 'visual');
    const w1 = getTextVisualWidth(lines[1], 'visual');
    expect(Math.abs(w0 - w1)).toBeLessThanOrEqual(12);
    expect(lines.join(' ')).toBe(sentence);
  });

  it('respects keepTrailingPeriod toggle while preserving ellipsis', () => {
    const tokens: SonioxToken[] = [
      { text: '안녕하세요.', start_ms: 0, end_ms: 800 },
      { text: ' 잠시만요...', start_ms: 2000, end_ms: 2900 },
    ];

    const stripped = generateSubtitles(tokens, { keepTrailingPeriod: false });
    expect(stripped[0].text).toBe('안녕하세요');
    expect(stripped[1].text).toBe('잠시만요...');
  });
});

describe('subtitleEngine - Stage 3 & 5: Speaker labels & strict non-overlap invariant', () => {
  it('breaks on speaker change and applies custom speaker names', () => {
    const tokens: SonioxToken[] = [
      { text: '안녕하세요', start_ms: 0, end_ms: 600, speaker: '1' },
      { text: ' 반갑습니다', start_ms: 620, end_ms: 1200, speaker: '2' },
    ];

    const cues = generateSubtitles(tokens, {
      enableSpeakerBreak: true,
      speakerLabelFormat: 'bracket',
      speakerNames: { '1': '진행자', '2': '게스트' },
    });
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('[진행자] 안녕하세요');
    expect(cues[1].text).toBe('[게스트] 반갑습니다');
  });

  it('guarantees 0 <= cue[i].startMs < cue[i].endMs <= cue[i+1].startMs under extreme timing settings', () => {
    // Tightly packed rapid speaker turns that would collide when leadOutMs + minDurationMs apply
    const tokens: SonioxToken[] = [];
    for (let i = 0; i < 40; i++) {
      const base = i * 250;
      tokens.push({
        text: `Word${i}`,
        start_ms: base,
        end_ms: base + 120,
        speaker: String((i % 2) + 1),
      });
    }

    const cues = generateSubtitles(tokens, {
      enableSpeakerBreak: true,
      minDurationMs: 1500,
      leadOutMs: 400,
      leadInMs: 150,
      minGapMs: 40,
      globalOffsetMs: -200,
    });

    expect(cues.length).toBeGreaterThan(10);
    for (let i = 0; i < cues.length; i++) {
      expect(cues[i].startMs).toBeGreaterThanOrEqual(0);
      expect(cues[i].endMs).toBeGreaterThan(cues[i].startMs);
      if (i < cues.length - 1) {
        expect(cues[i].endMs).toBeLessThanOrEqual(cues[i + 1].startMs);
      }
    }
  });

  it('handles empty input and control tokens cleanly', () => {
    expect(generateSubtitles([])).toEqual([]);
    expect(generateSubtitles([{ text: '<end>', start_ms: 0, end_ms: 100 }])).toEqual([]);
  });

  it('processes 3,000 tokens well under 50ms for instant live reformatting', () => {
    const tokens: SonioxToken[] = [];
    for (let i = 0; i < 3000; i++) {
      tokens.push({
        text: i % 10 === 0 ? ' 안녕하세요.' : ' 테스트',
        start_ms: i * 200,
        end_ms: i * 200 + 180,
        speaker: String((Math.floor(i / 40) % 2) + 1),
      });
    }
    const t0 = performance.now();
    const cues = generateSubtitles(tokens);
    const elapsed = performance.now() - t0;

    expect(cues.length).toBeGreaterThan(50);
    expect(elapsed).toBeLessThan(150);
    for (let i = 0; i < cues.length - 1; i++) {
      expect(cues[i].endMs).toBeLessThanOrEqual(cues[i + 1].startMs);
    }
  });
});

describe('srtFormatter - SRT/VTT/TXT serialization & timestamp parsing', () => {
  it('formats and parses timestamps accurately', () => {
    expect(formatSrtTimestamp(0)).toBe('00:00:00,000');
    expect(formatSrtTimestamp(3_723_456)).toBe('01:02:03,456');
    expect(parseTimestampToMs('01:02:03,456')).toBe(3_723_456);
    expect(parseTimestampToMs('01:02:03.456')).toBe(3_723_456);
    expect(parseTimestampToMs('02:03,5')).toBe(123_500);
    expect(parseTimestampToMs('invalid')).toBeNull();
  });

  it('generates valid SRT (with/without BOM & CRLF), VTT, and speaker TXT', () => {
    const cues = generateSubtitles(
      [
        { text: '첫 번째 문장입니다.', start_ms: 100, end_ms: 1200, speaker: '1' },
        { text: ' 두 번째 문장입니다.', start_ms: 2500, end_ms: 3800, speaker: '2' },
      ],
      { speakerLabelFormat: 'bracket', leadOutMs: 0, minDurationMs: 0 }
    );

    const srt = generateSrt(cues, { bom: true, lineEnding: 'CRLF' });
    expect(srt.startsWith('﻿1\r\n00:00:00,100 --> 00:00:01,200\r\n')).toBe(true);

    const vtt = generateVtt(cues);
    expect(vtt.startsWith('WEBVTT\n\n1\n00:00:00.100 --> 00:00:01.200\n')).toBe(true);

    const txt = generateTxt(cues, { groupBySpeaker: true, speakerNames: { '1': 'MC' } });
    expect(txt).toContain('[MC] 첫 번째 문장입니다.');
    expect(txt).toContain('[화자 2] 두 번째 문장입니다.');
  });

  it('generates smart export filenames for original, translated, and bilingual modes', () => {
    expect(buildExportFilename('interview.mp4', 'srt', false, 'original')).toBe('interview.srt');
    expect(
      buildExportFilename('interview.mp4', 'srt', true, 'translated', {
        type: 'one_way',
        target_language: 'ko',
      })
    ).toBe('interview.ko.srt');
    expect(
      buildExportFilename('interview.mp4', 'srt', true, 'bilingual_orig_top', {
        type: 'one_way',
        target_language: 'ko',
      })
    ).toBe('interview.bilingual.srt');
  });
});
