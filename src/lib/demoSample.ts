import type { HistoryRecord, SonioxToken } from '../types/soniox';

/**
 * Sample Soniox Async API output (with speaker diarization & one-way Korean translation)
 * for instant preview of the Studio Workspace without spending API credits.
 */
export const DEMO_TOKENS: SonioxToken[] = [
  // Block 1 - Speaker 1 (English -> Korean)
  { text: 'Welcome', start_ms: 400, end_ms: 820, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' every', start_ms: 840, end_ms: 1080, speaker: '1', language: 'en', translation_status: 'original' },
  { text: 'one', start_ms: 1080, end_ms: 1320, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' to', start_ms: 1360, end_ms: 1500, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' today', start_ms: 1540, end_ms: 1860, speaker: '1', language: 'en', translation_status: 'original' },
  { text: "'s", start_ms: 1860, end_ms: 1960, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' deep', start_ms: 2000, end_ms: 2280, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' dive', start_ms: 2300, end_ms: 2620, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' into', start_ms: 2660, end_ms: 2880, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' Son', start_ms: 2920, end_ms: 3120, speaker: '1', language: 'en', translation_status: 'original' },
  { text: 'iox', start_ms: 3120, end_ms: 3360, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' speech', start_ms: 3400, end_ms: 3760, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' tech', start_ms: 3800, end_ms: 4060, speaker: '1', language: 'en', translation_status: 'original' },
  { text: 'nology', start_ms: 4060, end_ms: 4460, speaker: '1', language: 'en', translation_status: 'original' },
  { text: '.', start_ms: 4460, end_ms: 4520, speaker: '1', language: 'en', translation_status: 'original' },
  { text: '오늘', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 소니옥스', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 음성', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 기술', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 심층', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 세션에', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 오신', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 여러분을', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 환영합니다.', language: 'ko', source_language: 'en', translation_status: 'translation' },

  // Block 2 - Speaker 2 (English -> Korean)
  { text: 'Thanks', start_ms: 5300, end_ms: 5620, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' for', start_ms: 5660, end_ms: 5820, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' having', start_ms: 5860, end_ms: 6180, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' me', start_ms: 6200, end_ms: 6420, speaker: '2', language: 'en', translation_status: 'original' },
  { text: '!', start_ms: 6420, end_ms: 6480, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' 초대해', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 주셔서', language: 'ko', source_language: 'en', translation_status: 'translation' },
  { text: ' 감사합니다!', language: 'ko', source_language: 'en', translation_status: 'translation' },

  // Block 3 - Speaker 2 continues after pause
  { text: 'The', start_ms: 7300, end_ms: 7460, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' best', start_ms: 7500, end_ms: 7780, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' part', start_ms: 7820, end_ms: 8100, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' is', start_ms: 8140, end_ms: 8280, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' that', start_ms: 8320, end_ms: 8500, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' you', start_ms: 8540, end_ms: 8700, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' can', start_ms: 8740, end_ms: 8920, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' re', start_ms: 8960, end_ms: 9120, speaker: '2', language: 'en', translation_status: 'original' },
  { text: 'format', start_ms: 9120, end_ms: 9480, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' line', start_ms: 9520, end_ms: 9780, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' breaks,', start_ms: 9820, end_ms: 10200, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' speaker', start_ms: 10360, end_ms: 10720, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' names,', start_ms: 10760, end_ms: 11120, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' and', start_ms: 11180, end_ms: 11340, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' bilingual', start_ms: 11380, end_ms: 11920, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' layouts', start_ms: 11960, end_ms: 12420, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' instantly', start_ms: 12460, end_ms: 13000, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' without', start_ms: 13060, end_ms: 13440, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' calling', start_ms: 13480, end_ms: 13840, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' the', start_ms: 13880, end_ms: 14000, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' API', start_ms: 14040, end_ms: 14460, speaker: '2', language: 'en', translation_status: 'original' },
  { text: ' again.', start_ms: 14500, end_ms: 14950, speaker: '2', language: 'en', translation_status: 'original' },
  {
    text: '가장 좋은 점은 API를 다시 호출하지 않고도 줄바꿈, 화자 이름, 이중언어 자막 형식을 즉시 바꿀 수 있다는 것입니다.',
    language: 'ko',
    source_language: 'en',
    translation_status: 'translation',
  },

  // Block 4 - Speaker 1
  { text: 'Try', start_ms: 15800, end_ms: 16080, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' switching', start_ms: 16120, end_ms: 16560, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' presets', start_ms: 16600, end_ms: 17060, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' on', start_ms: 17100, end_ms: 17260, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' the', start_ms: 17300, end_ms: 17420, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' left', start_ms: 17460, end_ms: 17760, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' panel', start_ms: 17800, end_ms: 18140, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' right', start_ms: 18180, end_ms: 18480, speaker: '1', language: 'en', translation_status: 'original' },
  { text: ' now!', start_ms: 18520, end_ms: 18950, speaker: '1', language: 'en', translation_status: 'original' },
  {
    text: '지금 바로 왼쪽 패널에서 쇼츠 프리셋이나 이중언어 모드로 전환해 보세요!',
    language: 'ko',
    source_language: 'en',
    translation_status: 'translation',
  },
];

export function createDemoRecord(): HistoryRecord {
  return {
    id: `demo-${Date.now()}`,
    createdAt: Date.now(),
    filename: 'soniox_keynote_demo.mp4',
    sourceType: 'demo',
    durationSec: 20,
    model: 'stt-async-v6',
    languageHints: ['en', 'ko'],
    hasSpeakerDiarization: true,
    hasTranslation: true,
    translationConfig: { type: 'one_way', target_language: 'ko' },
    tokens: DEMO_TOKENS,
    rawText: DEMO_TOKENS.filter((t) => t.translation_status !== 'translation')
      .map((t) => t.text)
      .join(''),
  };
}
