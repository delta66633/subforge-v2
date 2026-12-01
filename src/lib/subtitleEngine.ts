import {
  DEFAULT_FORMAT_OPTIONS,
  type SonioxToken,
  type SubtitleCue,
  type SubtitleFormatOptions,
  type WidthMode,
} from '../types/soniox';

export interface AlignedBlock {
  originalTokens: SonioxToken[];
  translatedTokens: SonioxToken[];
  startMs: number;
  endMs: number;
  speaker?: string;
  originalLanguage?: string;
  translatedLanguage?: string;
}

export interface WordUnit {
  text: string;
  startMs: number;
  endMs: number;
  speaker?: string;
  language?: string;
  noSpaceBefore?: boolean;
}

const SENTENCE_END_RE = /[.?!。？！…]["”’')\]」』】]*$/;
const CLAUSE_BREAK_RE = /[,;:—–、，；：]["”’')\]」』】]*$/;
const PURE_ATTACHING_PUNCT_RE = /^[.,!?;:…'"”’)\]}、。，！？；：—–~·」』】]+$/;
const CONTROL_TOKEN_RE = /^<[a-zA-Z0-9_-]+>$/;

export function isWideChar(codePoint: number): boolean {
  return (
    (codePoint >= 0x1100 && codePoint <= 0x11ff) || // Hangul Jamo
    (codePoint >= 0x2e80 && codePoint <= 0x303f) || // CJK Radicals & Punctuation
    (codePoint >= 0x3040 && codePoint <= 0x30ff) || // Hiragana & Katakana
    (codePoint >= 0x3130 && codePoint <= 0x318f) || // Hangul Compatibility Jamo
    (codePoint >= 0x3200 && codePoint <= 0x9fff) || // CJK Unified Ideographs
    (codePoint >= 0xa960 && codePoint <= 0xa97f) || // Hangul Jamo Extended-A
    (codePoint >= 0xac00 && codePoint <= 0xd7af) || // Hangul Syllables
    (codePoint >= 0xd7b0 && codePoint <= 0xd7ff) || // Hangul Jamo Extended-B
    (codePoint >= 0xf900 && codePoint <= 0xfaff) || // CJK Compatibility Ideographs
    (codePoint >= 0xfe10 && codePoint <= 0xfe6f) || // Vertical / Small Forms
    (codePoint >= 0xff00 && codePoint <= 0xff60) || // Fullwidth Forms
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) || // Fullwidth Symbols
    codePoint >= 0x1f300 // Emoji & Supplementary CJK
  );
}

export function isSpacelessCjkText(text: string): boolean {
  if (!text) return false;
  let hasSpacelessCjk = false;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    // Hangul uses spaces between eojeols, so exclude Hangul
    if (
      (cp >= 0xac00 && cp <= 0xd7af) ||
      (cp >= 0x3130 && cp <= 0x318f) ||
      (cp >= 0x1100 && cp <= 0x11ff)
    ) {
      return false;
    }
    if (
      (cp >= 0x3040 && cp <= 0x30ff) || // Hiragana & Katakana
      (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
      (cp >= 0x3400 && cp <= 0x4dbf)
    ) {
      hasSpacelessCjk = true;
    }
  }
  return hasSpacelessCjk;
}

export function getTextVisualWidth(text: string, mode: WidthMode = 'visual'): number {
  if (mode === 'chars') {
    return Array.from(text).length;
  }
  let width = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    width += isWideChar(cp) ? 2 : 1;
  }
  return width;
}

export function hasTranslationTokens(tokens: SonioxToken[]): boolean {
  return tokens.some((t) => t.translation_status === 'translation' && t.text.trim().length > 0);
}

export function extractSpeakers(tokens: SonioxToken[]): string[] {
  const set = new Set<string>();
  for (const t of tokens) {
    if (t.speaker !== undefined && t.speaker !== null && String(t.speaker).trim() !== '') {
      set.add(String(t.speaker));
    }
  }
  return Array.from(set).sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

/**
 * Stage 1: Translation Alignment
 * Pairs consecutive original tokens (with timestamps) with immediately following
 * translation tokens (which lack start_ms/end_ms in Soniox Async API).
 */
export function alignTokens(tokens: SonioxToken[]): AlignedBlock[] {
  const cleaned = tokens.filter(
    (t) => typeof t.text === 'string' && t.text.length > 0 && !CONTROL_TOKEN_RE.test(t.text.trim())
  );
  if (cleaned.length === 0) return [];

  const blocks: AlignedBlock[] = [];
  let curOrig: SonioxToken[] = [];
  let curTrans: SonioxToken[] = [];

  const finalizeBlock = (orig: SonioxToken[], trans: SonioxToken[]): AlignedBlock => {
    let startMs = Number.POSITIVE_INFINITY;
    let endMs = -1;
    let speaker: string | undefined;
    let originalLanguage: string | undefined;
    let translatedLanguage: string | undefined;

    for (const t of orig) {
      if (typeof t.start_ms === 'number' && Number.isFinite(t.start_ms)) {
        if (t.start_ms < startMs) startMs = t.start_ms;
      }
      if (typeof t.end_ms === 'number' && Number.isFinite(t.end_ms)) {
        if (t.end_ms > endMs) endMs = t.end_ms;
      } else if (typeof t.start_ms === 'number' && Number.isFinite(t.start_ms)) {
        if (t.start_ms + 120 > endMs) endMs = t.start_ms + 120;
      }
      if (!speaker && t.speaker) speaker = String(t.speaker);
      if (!originalLanguage && t.language) originalLanguage = t.language;
    }

    for (const t of trans) {
      if (!speaker && t.speaker) speaker = String(t.speaker);
      if (!translatedLanguage && t.language) translatedLanguage = t.language;
      if (!originalLanguage && t.source_language) originalLanguage = t.source_language;
    }

    if (!Number.isFinite(startMs)) startMs = 0;
    if (endMs < startMs) endMs = startMs + 500;

    return {
      originalTokens: orig,
      translatedTokens: trans,
      startMs,
      endMs,
      speaker,
      originalLanguage,
      translatedLanguage,
    };
  };

  for (const token of cleaned) {
    const isTrans = token.translation_status === 'translation';
    if (isTrans) {
      curTrans.push(token);
    } else {
      if (curTrans.length > 0) {
        blocks.push(finalizeBlock(curOrig, curTrans));
        curOrig = [];
        curTrans = [];
      }
      curOrig.push(token);
    }
  }

  if (curOrig.length > 0 || curTrans.length > 0) {
    blocks.push(finalizeBlock(curOrig, curTrans));
  }

  // Handle rare defensive edge case: a leading block that only had translation tokens
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.originalTokens.length === 0) {
      if (i > 0) {
        b.startMs = blocks[i - 1].endMs;
        b.endMs = b.startMs + 1000;
        b.speaker = b.speaker ?? blocks[i - 1].speaker;
      } else if (i + 1 < blocks.length) {
        b.startMs = Math.max(0, blocks[i + 1].startMs - 1000);
        b.endMs = blocks[i + 1].startMs;
        b.speaker = b.speaker ?? blocks[i + 1].speaker;
      }
    }
  }

  return blocks;
}

/**
 * Stage 2a: Sub-word -> WordUnit merging for timestamped original tokens.
 */
export function mergeOriginalTokensToWords(tokens: SonioxToken[]): WordUnit[] {
  const words: WordUnit[] = [];
  let pendingSpace = false;

  for (const tok of tokens) {
    if (!tok.text || CONTROL_TOKEN_RE.test(tok.text.trim())) continue;

    const hasLeadingSpace = /^\s/.test(tok.text);
    const hasTrailingSpace = /\s$/.test(tok.text);
    const clean = tok.text.trim();

    if (clean.length === 0) {
      pendingSpace = true;
      continue;
    }

    const speaker = tok.speaker !== undefined && tok.speaker !== '' ? String(tok.speaker) : undefined;
    const prev = words[words.length - 1];
    const startMs =
      typeof tok.start_ms === 'number' && Number.isFinite(tok.start_ms)
        ? tok.start_ms
        : prev
          ? prev.endMs
          : 0;
    const endMs =
      typeof tok.end_ms === 'number' && Number.isFinite(tok.end_ms)
        ? Math.max(startMs, tok.end_ms)
        : startMs + 80;

    // Attach standalone closing/sentence punctuation to the previous word so it's never orphaned
    if (
      prev &&
      PURE_ATTACHING_PUNCT_RE.test(clean) &&
      (speaker === undefined || prev.speaker === undefined || speaker === prev.speaker)
    ) {
      prev.text += clean;
      prev.endMs = Math.max(prev.endMs, endMs);
      pendingSpace = hasTrailingSpace;
      continue;
    }

    const speakerChanged = Boolean(prev && speaker !== prev.speaker);
    const significantPause = Boolean(prev && startMs - prev.endMs >= 250);
    const bothSpacelessCjk = Boolean(
      prev &&
        !hasLeadingSpace &&
        !pendingSpace &&
        isSpacelessCjkText(prev.text) &&
        isSpacelessCjkText(clean)
    );

    const shouldStartNewWord =
      !prev || hasLeadingSpace || pendingSpace || speakerChanged || significantPause || bothSpacelessCjk;

    if (shouldStartNewWord) {
      words.push({
        text: clean,
        startMs,
        endMs,
        speaker,
        language: tok.language,
        noSpaceBefore: Boolean(prev && bothSpacelessCjk && !hasLeadingSpace && !pendingSpace),
      });
    } else {
      // Sub-word merge (e.g. "Beau" + "ti" + "ful", "안녕" + "하" + "세요", "API" + "를")
      prev.text += clean;
      prev.endMs = Math.max(prev.endMs, endMs);
      if (!prev.language && tok.language) prev.language = tok.language;
    }

    pendingSpace = hasTrailingSpace;
  }

  return words;
}

/**
 * Stage 2b: Convert a translated block (which has no per-token timestamps)
 * into proportionally timed WordUnits across [block.startMs, block.endMs].
 */
export function buildTranslatedWordUnits(block: AlignedBlock, widthMode: WidthMode): WordUnit[] {
  const rawJoined = block.translatedTokens
    .map((t) => t.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

  if (!rawJoined) return [];

  const rawUnits: Array<{ text: string; noSpaceBefore: boolean }> = [];

  if (!rawJoined.includes(' ') && isSpacelessCjkText(rawJoined)) {
    // Preserve token boundaries for spaceless CJK (Japanese/Chinese) while attaching punctuation
    for (const tok of block.translatedTokens) {
      const clean = tok.text.trim();
      if (!clean) continue;
      if (rawUnits.length > 0 && PURE_ATTACHING_PUNCT_RE.test(clean)) {
        rawUnits[rawUnits.length - 1].text += clean;
      } else {
        rawUnits.push({ text: clean, noSpaceBefore: rawUnits.length > 0 });
      }
    }
  } else {
    const parts = rawJoined.split(' ').filter(Boolean);
    for (const part of parts) {
      if (rawUnits.length > 0 && PURE_ATTACHING_PUNCT_RE.test(part)) {
        rawUnits[rawUnits.length - 1].text += part;
      } else {
        rawUnits.push({ text: part, noSpaceBefore: false });
      }
    }
  }

  if (rawUnits.length === 0) return [];

  const weights = rawUnits.map((u) => Math.max(1, getTextVisualWidth(u.text, widthMode)));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const totalDuration = Math.max(100, block.endMs - block.startMs);

  let cumulative = 0;
  return rawUnits.map((u, idx) => {
    const startRatio = cumulative / totalWeight;
    cumulative += weights[idx];
    const endRatio = cumulative / totalWeight;

    const startMs = Math.round(block.startMs + startRatio * totalDuration);
    const endMs =
      idx === rawUnits.length - 1
        ? block.endMs
        : Math.max(startMs + 20, Math.round(block.startMs + endRatio * totalDuration));

    return {
      text: u.text,
      startMs,
      endMs,
      speaker: block.speaker,
      language: block.translatedLanguage ?? block.originalLanguage,
      noSpaceBefore: u.noSpaceBefore,
    };
  });
}

function joinWordUnits(words: WordUnit[]): string {
  let out = '';
  for (let i = 0; i < words.length; i++) {
    if (i > 0 && !words[i].noSpaceBefore) {
      out += ' ';
    }
    out += words[i].text;
  }
  return out;
}

function measureWordUnits(words: WordUnit[], mode: WidthMode): number {
  return getTextVisualWidth(joinWordUnits(words), mode);
}

function findBestSplitIndex(words: WordUnit[], minIdx: number): number {
  const n = words.length;
  if (n <= 1) return n;
  const startSearch = Math.max(1, minIdx);

  // Priority 1: Sentence boundary
  for (let i = n - 1; i >= startSearch; i--) {
    if (SENTENCE_END_RE.test(words[i - 1].text)) {
      return i;
    }
  }
  // Priority 2: Clause boundary
  for (let i = n - 1; i >= startSearch; i--) {
    if (CLAUSE_BREAK_RE.test(words[i - 1].text)) {
      return i;
    }
  }
  // Priority 3: Short pause (>= 250ms)
  let bestPauseIdx = -1;
  let bestPauseGap = 249;
  for (let i = n - 1; i >= startSearch; i--) {
    const gap = words[i].startMs - words[i - 1].endMs;
    if (gap > bestPauseGap) {
      bestPauseGap = gap;
      bestPauseIdx = i;
    }
  }
  if (bestPauseIdx !== -1) return bestPauseIdx;

  // Fallback: break at end of accumulated buffer
  return n;
}

function findBalancedMidSplit(
  combined: WordUnit[],
  maxTotalWidth: number,
  maxDurationMs: number,
  widthMode: WidthMode
): number | null {
  if (combined.length < 2) return null;
  const totalWidth = measureWordUnits(combined, widthMode);
  const target = totalWidth / 2;

  let bestIdx = -1;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 1; i < combined.length; i++) {
    const left = combined.slice(0, i);
    const right = combined.slice(i);

    const leftW = measureWordUnits(left, widthMode);
    const rightW = measureWordUnits(right, widthMode);
    if (leftW > maxTotalWidth || rightW > maxTotalWidth) continue;

    const leftDur = left[left.length - 1].endMs - left[0].startMs;
    const rightDur = right[right.length - 1].endMs - right[0].startMs;
    if (leftDur > maxDurationMs || rightDur > maxDurationMs) continue;

    let score = Math.abs(leftW - target);
    if (SENTENCE_END_RE.test(left[left.length - 1].text)) score -= 8;
    else if (CLAUSE_BREAK_RE.test(left[left.length - 1].text)) score -= 5;
    else if (right[0].startMs - left[left.length - 1].endMs >= 200) score -= 4;

    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx !== -1 ? bestIdx : null;
}

/**
 * Stage 3: Semantic & Breath-based Cue Segmentation
 */
export function segmentWordsIntoGroups(
  words: WordUnit[],
  options: SubtitleFormatOptions,
  effectiveMaxLines?: number
): WordUnit[][] {
  if (words.length === 0) return [];

  const maxLines = effectiveMaxLines ?? options.maxLines;
  const maxTotalWidth = Math.max(8, maxLines * options.maxWidthPerLine);

  // Step 3.1: Split into hard groups (speaker changes & long pauses never crossed)
  const hardGroups: WordUnit[][] = [];
  let currentHard: WordUnit[] = [words[0]];

  for (let i = 1; i < words.length; i++) {
    const prev = words[i - 1];
    const curr = words[i];
    const speakerBreak =
      options.enableSpeakerBreak &&
      prev.speaker !== undefined &&
      curr.speaker !== undefined &&
      prev.speaker !== curr.speaker;
    const pauseBreak = curr.startMs - prev.endMs >= options.maxPauseGapMs;

    if (speakerBreak || pauseBreak) {
      hardGroups.push(currentHard);
      currentHard = [curr];
    } else {
      currentHard.push(curr);
    }
  }
  if (currentHard.length > 0) hardGroups.push(currentHard);

  // Step 3.2: Segment each hard group by width, duration, and natural boundaries
  const allCues: WordUnit[][] = [];

  for (const group of hardGroups) {
    const groupCues: WordUnit[][] = [];
    let buffer: WordUnit[] = [];

    for (let i = 0; i < group.length; i++) {
      const word = group[i];
      if (buffer.length === 0) {
        buffer.push(word);
        continue;
      }

      const candidate = [...buffer, word];
      const candWidth = measureWordUnits(candidate, options.widthMode);
      const candDuration = word.endMs - buffer[0].startMs;

      if (candWidth > maxTotalWidth || candDuration > options.maxDurationMs) {
        const minSplit = Math.max(1, Math.floor(buffer.length * 0.35));
        const splitIdx = findBestSplitIndex(buffer, minSplit);
        groupCues.push(buffer.slice(0, splitIdx));
        buffer = [...buffer.slice(splitIdx), word];
      } else {
        buffer.push(word);

        // Soft break at sentence end when cue is already comfortably filled (>= 60%)
        const bufWidth = candWidth;
        const bufDuration = candDuration;
        if (
          SENTENCE_END_RE.test(word.text) &&
          (bufWidth >= maxTotalWidth * 0.6 || bufDuration >= options.maxDurationMs * 0.65)
        ) {
          groupCues.push(buffer);
          buffer = [];
        }
      }
    }

    if (buffer.length > 0) {
      groupCues.push(buffer);
    }

    // Step 3.3: Orphan word prevention (rebalance last 2 cues if trailing tail is tiny)
    if (groupCues.length >= 2) {
      const last = groupCues[groupCues.length - 1];
      const prev = groupCues[groupCues.length - 2];
      const lastWidth = measureWordUnits(last, options.widthMode);
      const prevEndsSentence = SENTENCE_END_RE.test(prev[prev.length - 1].text);

      const isOrphan =
        !prevEndsSentence &&
        last.length <= 2 &&
        lastWidth < maxTotalWidth * 0.28;

      if (isOrphan) {
        const combined = [...prev, ...last];
        const midIdx = findBalancedMidSplit(
          combined,
          maxTotalWidth,
          options.maxDurationMs,
          options.widthMode
        );
        if (midIdx !== null) {
          groupCues[groupCues.length - 2] = combined.slice(0, midIdx);
          groupCues[groupCues.length - 1] = combined.slice(midIdx);
        }
      }
    }

    allCues.push(...groupCues);
  }

  return allCues;
}

export function formatSpeakerPrefix(
  speaker: string | undefined,
  options: SubtitleFormatOptions
): string {
  if (!speaker || options.speakerLabelFormat === 'none') return '';
  const custom = options.speakerNames[speaker]?.trim();
  const displayName = custom || `화자 ${speaker}`;
  switch (options.speakerLabelFormat) {
    case 'bracket':
      return `[${displayName}] `;
    case 'colon':
      return `${displayName}: `;
    case 'dash':
      return '- ';
    default:
      return '';
  }
}

export function applyTrailingPeriodOption(text: string, keepTrailingPeriod: boolean): string {
  if (keepTrailingPeriod) return text;
  // Remove a single trailing period ('.' or '。'), preserving ellipsis ('...' or '…')
  if (text.endsWith('...') || text.endsWith('…')) return text;
  if (text.endsWith('.') && !text.endsWith('..')) {
    return text.slice(0, -1);
  }
  if (text.endsWith('。')) {
    return text.slice(0, -1);
  }
  return text;
}

interface WrapToken {
  text: string;
  noSpaceBefore: boolean;
}

function tokenizeForWrap(text: string, maxWidthPerLine: number, widthMode: WidthMode): WrapToken[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const tokens: WrapToken[] = [];
  const spaceParts = trimmed.split(/\s+/).filter(Boolean);

  for (let pIdx = 0; pIdx < spaceParts.length; pIdx++) {
    const part = spaceParts[pIdx];
    const partWidth = getTextVisualWidth(part, widthMode);

    // Only split inside a spaceless chunk if it's spaceless CJK (Japanese/Chinese) and longer than maxWidthPerLine
    // Never break Korean eojeols or Latin words mid-word!
    if (partWidth > maxWidthPerLine && isSpacelessCjkText(part)) {
      const chars = Array.from(part);
      for (let c = 0; c < chars.length; c++) {
        const ch = chars[c];
        if (tokens.length > 0 && PURE_ATTACHING_PUNCT_RE.test(ch)) {
          tokens[tokens.length - 1].text += ch;
        } else {
          tokens.push({
            text: ch,
            noSpaceBefore: c > 0 || pIdx === 0 ? c > 0 : false,
          });
        }
      }
    } else {
      tokens.push({
        text: part,
        noSpaceBefore: false,
      });
    }
  }

  return tokens;
}

function joinWrapRange(tokens: WrapToken[], start: number, end: number): string {
  let s = '';
  for (let i = start; i < end; i++) {
    if (i > start && !tokens[i].noSpaceBefore) s += ' ';
    s += tokens[i].text;
  }
  return s;
}

function wrapGreedy(
  tokens: WrapToken[],
  maxLines: number,
  maxWidthPerLine: number,
  widthMode: WidthMode
): string[] {
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!current) {
      current = t.text;
      continue;
    }
    const candidate = t.noSpaceBefore ? current + t.text : `${current} ${t.text}`;
    if (
      getTextVisualWidth(candidate, widthMode) <= maxWidthPerLine ||
      lines.length >= maxLines - 1
    ) {
      current = candidate;
    } else {
      lines.push(current);
      current = t.text;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Stage 4: Balanced Line Wrapping (DP Optimal Partition with Bottom-Heavy Pyramid Preference)
 */
export function wrapLines(
  rawText: string,
  maxLines: number,
  maxWidthPerLine: number,
  widthMode: WidthMode = 'visual',
  balancedWrap = true
): string[] {
  const cleaned = rawText.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [''];

  const totalWidth = getTextVisualWidth(cleaned, widthMode);
  if (maxLines <= 1 || totalWidth <= maxWidthPerLine) {
    return [cleaned];
  }

  const tokens = tokenizeForWrap(cleaned, maxWidthPerLine, widthMode);
  if (tokens.length <= 1) {
    return [cleaned];
  }

  if (!balancedWrap) {
    return wrapGreedy(tokens, maxLines, maxWidthPerLine, widthMode);
  }

  const n = tokens.length;
  const minNeededLines = Math.min(maxLines, Math.max(2, Math.ceil(totalWidth / maxWidthPerLine)));

  // Precompute line texts and widths for all ranges [i, j)
  const rangeWidth = (i: number, j: number): number =>
    getTextVisualWidth(joinWrapRange(tokens, i, j), widthMode);

  const solveForKLines = (k: number): { lines: string[]; cost: number; overflow: number } => {
    const target = totalWidth / k;
    const INF = 1e15;

    // dp[l][j] = min cost to place tokens[0..j) onto l lines
    const dp: number[][] = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(INF));
    const prevSplit: number[][] = Array.from({ length: k + 1 }, () =>
      new Array<number>(n + 1).fill(-1)
    );
    const prevWidth: number[][] = Array.from({ length: k + 1 }, () =>
      new Array<number>(n + 1).fill(0)
    );

    dp[0][0] = 0;

    for (let l = 1; l <= k; l++) {
      for (let j = l; j <= n; j++) {
        // If this is the last line, only evaluate j === n
        if (l === k && j !== n) continue;

        for (let i = l - 1; i < j; i++) {
          if (dp[l - 1][i] >= INF) continue;

          const w = rangeWidth(i, j);
          const diff = w - target;
          let lineCost = diff * diff;

          // Strongly discourage exceeding maxWidthPerLine
          if (w > maxWidthPerLine) {
            const over = w - maxWidthPerLine;
            lineCost += 500 + over * over * 60;
          }

          // Discourage tiny single-word orphan lines when there are alternatives
          if (j - i === 1 && w < target * 0.35 && n > k) {
            lineCost += 45;
          }

          // Punctuation break bonus at the end of a non-final line
          if (l < k) {
            const endTok = tokens[j - 1].text;
            if (SENTENCE_END_RE.test(endTok)) {
              lineCost -= 40;
            } else if (CLAUSE_BREAK_RE.test(endTok)) {
              lineCost -= 25;
            }
          }

          // Bottom-Heavy Pyramid preference: prefer lower lines equal or slightly wider than upper lines
          if (l > 1) {
            const upperW = prevWidth[l - 1][i];
            if (upperW > w + 2) {
              lineCost += (upperW - w) * 1.8;
            } else if (w >= upperW && w - upperW <= 8) {
              lineCost -= 6;
            }
          }

          const total = dp[l - 1][i] + lineCost;
          if (total < dp[l][j]) {
            dp[l][j] = total;
            prevSplit[l][j] = i;
            prevWidth[l][j] = w;
          }
        }
      }
    }

    if (dp[k][n] >= INF) {
      const greedy = wrapGreedy(tokens, k, maxWidthPerLine, widthMode);
      return { lines: greedy, cost: INF, overflow: 999 };
    }

    const lines: string[] = [];
    let cur = n;
    let maxOver = 0;
    for (let l = k; l >= 1; l--) {
      const start = prevSplit[l][cur];
      const text = joinWrapRange(tokens, start, cur);
      const w = getTextVisualWidth(text, widthMode);
      if (w > maxWidthPerLine) maxOver = Math.max(maxOver, w - maxWidthPerLine);
      lines.unshift(text);
      cur = start;
    }

    return { lines, cost: dp[k][n], overflow: maxOver };
  };

  let best = solveForKLines(minNeededLines);
  // If minNeededLines overflows maxWidthPerLine and we have room for more lines, try k + 1
  if (best.overflow > 0 && minNeededLines < maxLines) {
    for (let k = minNeededLines + 1; k <= maxLines; k++) {
      const candidate = solveForKLines(k);
      if (candidate.overflow < best.overflow || (candidate.overflow === 0 && best.overflow > 0)) {
        best = candidate;
        if (best.overflow === 0) break;
      }
    }
  }

  return best.lines;
}

export function calculateCps(text: string, startMs: number, endMs: number): number {
  const durationSec = Math.max(0.1, (endMs - startMs) / 1000);
  const visibleChars = Array.from(text.replace(/\s+/g, '')).length;
  return Math.round((visibleChars / durationSec) * 10) / 10;
}

interface RawCueDraft {
  startMs: number;
  endMs: number;
  lines: string[];
  speaker?: string;
  language?: string;
  originalText?: string;
  translatedText?: string;
}

/**
 * Stage 5: Timing Polish & Strict Non-Overlap Invariant Enforcement
 */
export function polishCueTimings(
  drafts: RawCueDraft[],
  options: SubtitleFormatOptions
): SubtitleCue[] {
  if (drafts.length === 0) return [];

  // Sort defensively by startMs while keeping original order for ties
  const items = drafts
    .map((d, idx) => ({ ...d, origIdx: idx }))
    .sort((a, b) => a.startMs - b.startMs || a.origIdx - b.origIdx);

  // Step 5.1: Apply globalOffset, leadIn, leadOut, minDuration
  const adjusted = items.map((item, idx) => {
    let startMs = Math.max(0, Math.round(item.startMs + options.globalOffsetMs));
    let endMs = Math.max(startMs + 50, Math.round(item.endMs + options.globalOffsetMs));

    // Lead-in: shift start earlier without crossing 0 or previous raw end
    if (options.leadInMs > 0) {
      const prevRawEnd =
        idx > 0
          ? Math.max(0, Math.round(items[idx - 1].endMs + options.globalOffsetMs))
          : 0;
      startMs = Math.max(prevRawEnd, startMs - options.leadInMs, 0);
    }

    // Lead-out: extend end for readability
    if (options.leadOutMs > 0) {
      endMs += options.leadOutMs;
    }

    // Min duration guarantee
    if (endMs - startMs < options.minDurationMs) {
      endMs = startMs + options.minDurationMs;
    }

    return {
      ...item,
      startMs,
      endMs,
    };
  });

  // Step 5.2: Enforce strict non-overlap & monotonic invariant:
  // 0 <= cue[i].startMs < cue[i].endMs <= cue[i+1].startMs
  const minGap = Math.max(0, Math.round(options.minGapMs));

  for (let i = 0; i < adjusted.length; i++) {
    adjusted[i].startMs = Math.max(0, adjusted[i].startMs);
    if (adjusted[i].endMs <= adjusted[i].startMs) {
      adjusted[i].endMs = adjusted[i].startMs + 100;
    }

    if (i < adjusted.length - 1) {
      const next = adjusted[i + 1];
      const maxEndWithGap = next.startMs - minGap;

      if (adjusted[i].endMs > maxEndWithGap) {
        adjusted[i].endMs = Math.max(adjusted[i].startMs + 100, maxEndWithGap);
      }

      // If still overlapping next.startMs (e.g., ultra-tight adjacent tokens < 100ms apart)
      if (adjusted[i].endMs > next.startMs) {
        if (next.startMs > adjusted[i].startMs) {
          adjusted[i].endMs = next.startMs;
        } else {
          // next.startMs <= curr.startMs: push next forward strictly after curr.endMs
          adjusted[i].endMs = Math.max(adjusted[i].startMs + 50, adjusted[i].endMs);
          next.startMs = adjusted[i].endMs;
          if (next.endMs <= next.startMs) {
            next.endMs = next.startMs + 100;
          }
        }
      }
    }
  }

  return adjusted.map((item, idx) => {
    const text = item.lines.join('\n');
    return {
      id: `cue-${idx + 1}-${item.startMs}`,
      index: idx + 1,
      startMs: item.startMs,
      endMs: item.endMs,
      text,
      lines: item.lines,
      speaker: item.speaker,
      language: item.language,
      originalText: item.originalText,
      translatedText: item.translatedText,
      cps: calculateCps(text, item.startMs, item.endMs),
    };
  });
}

function buildBilingualDrafts(
  blocks: AlignedBlock[],
  options: SubtitleFormatOptions
): RawCueDraft[] {
  const drafts: RawCueDraft[] = [];
  const origLinesCap = Math.max(1, Math.floor(options.maxLines / 2));
  const transLinesCap = Math.max(1, Math.ceil(options.maxLines / 2));

  for (const block of blocks) {
    const origWords = mergeOriginalTokensToWords(block.originalTokens);
    const transWords =
      block.translatedTokens.length > 0
        ? buildTranslatedWordUnits(block, options.widthMode)
        : [];

    if (origWords.length === 0 && transWords.length === 0) continue;

    // Segment original words using the original line budget
    const origGroups =
      origWords.length > 0
        ? segmentWordsIntoGroups(origWords, options, origLinesCap)
        : [];

    if (origGroups.length <= 1) {
      const origRaw = applyTrailingPeriodOption(
        joinWordUnits(origWords),
        options.keepTrailingPeriod
      );
      const transRaw = applyTrailingPeriodOption(
        joinWordUnits(transWords),
        options.keepTrailingPeriod
      );

      const speaker = origWords[0]?.speaker ?? block.speaker;
      const prefix = formatSpeakerPrefix(speaker, options);

      const origWrapped = origRaw
        ? wrapLines(
            options.translationOutputMode === 'bilingual_orig_top' ? prefix + origRaw : origRaw,
            origLinesCap,
            options.maxWidthPerLine,
            options.widthMode,
            options.balancedWrap
          )
        : [];
      const transWrapped = transRaw
        ? wrapLines(
            options.translationOutputMode === 'bilingual_trans_top' ? prefix + transRaw : transRaw,
            transLinesCap,
            options.maxWidthPerLine,
            options.widthMode,
            options.balancedWrap
          )
        : [];

      const lines =
        options.translationOutputMode === 'bilingual_orig_top'
          ? [...origWrapped, ...transWrapped]
          : [...transWrapped, ...origWrapped];

      if (lines.length === 0) continue;

      drafts.push({
        startMs: origWords.length > 0 ? origWords[0].startMs : block.startMs,
        endMs: origWords.length > 0 ? origWords[origWords.length - 1].endMs : block.endMs,
        lines,
        speaker,
        language: block.translatedLanguage ?? block.originalLanguage,
        originalText: origRaw || undefined,
        translatedText: transRaw || undefined,
      });
    } else {
      // Proportionally slice translation words across the original sub-cues
      const origGroupWidths = origGroups.map((g) =>
        Math.max(1, measureWordUnits(g, options.widthMode))
      );
      const totalOrigW = origGroupWidths.reduce((a, b) => a + b, 0);
      let transCursor = 0;

      for (let gIdx = 0; gIdx < origGroups.length; gIdx++) {
        const g = origGroups[gIdx];
        const ratio = origGroupWidths[gIdx] / totalOrigW;
        const isLast = gIdx === origGroups.length - 1;
        const takeCount = isLast
          ? transWords.length - transCursor
          : Math.max(
              transWords.length > 0 ? 1 : 0,
              Math.round(transWords.length * ratio)
            );
        const transSlice = transWords.slice(transCursor, transCursor + Math.max(0, takeCount));
        transCursor += transSlice.length;

        const origRaw = applyTrailingPeriodOption(joinWordUnits(g), options.keepTrailingPeriod);
        const transRaw = applyTrailingPeriodOption(
          joinWordUnits(transSlice),
          options.keepTrailingPeriod
        );
        const speaker = g[0]?.speaker ?? block.speaker;
        const prefix = formatSpeakerPrefix(speaker, options);

        const origWrapped = origRaw
          ? wrapLines(
              options.translationOutputMode === 'bilingual_orig_top' ? prefix + origRaw : origRaw,
              origLinesCap,
              options.maxWidthPerLine,
              options.widthMode,
              options.balancedWrap
            )
          : [];
        const transWrapped = transRaw
          ? wrapLines(
              options.translationOutputMode === 'bilingual_trans_top' ? prefix + transRaw : transRaw,
              transLinesCap,
              options.maxWidthPerLine,
              options.widthMode,
              options.balancedWrap
            )
          : [];

        const lines =
          options.translationOutputMode === 'bilingual_orig_top'
            ? [...origWrapped, ...transWrapped]
            : [...transWrapped, ...origWrapped];

        if (lines.length === 0) continue;

        drafts.push({
          startMs: g[0].startMs,
          endMs: g[g.length - 1].endMs,
          lines,
          speaker,
          language: block.translatedLanguage ?? block.originalLanguage,
          originalText: origRaw || undefined,
          translatedText: transRaw || undefined,
        });
      }
    }
  }

  return drafts;
}

/**
 * Main 5-Stage Pure Function Entry Point:
 * SonioxToken[] + SubtitleFormatOptions -> SubtitleCue[]
 */
export function generateSubtitles(
  tokens: SonioxToken[],
  partialOptions: Partial<SubtitleFormatOptions> = {}
): SubtitleCue[] {
  const options: SubtitleFormatOptions = {
    ...DEFAULT_FORMAT_OPTIONS,
    ...partialOptions,
    speakerNames: {
      ...DEFAULT_FORMAT_OPTIONS.speakerNames,
      ...(partialOptions.speakerNames ?? {}),
    },
  };

  if (!tokens || tokens.length === 0) return [];

  // Stage 1: Translation Alignment
  const blocks = alignTokens(tokens);
  if (blocks.length === 0) return [];

  const hasTranslations = blocks.some((b) => b.translatedTokens.length > 0);
  const mode = hasTranslations ? options.translationOutputMode : 'original';

  // Bilingual mode
  if (mode === 'bilingual_orig_top' || mode === 'bilingual_trans_top') {
    const bilingualDrafts = buildBilingualDrafts(blocks, options);
    return polishCueTimings(bilingualDrafts, options);
  }

  // Single-stream mode ('original' or 'translated')
  // Stage 2: Convert blocks to WordUnit[]
  const allWords: WordUnit[] = [];
  for (const block of blocks) {
    if (mode === 'translated') {
      if (block.translatedTokens.length > 0) {
        allWords.push(...buildTranslatedWordUnits(block, options.widthMode));
      } else {
        // Fallback for untranslated segments (e.g., already in target language, translation_status === 'none')
        allWords.push(...mergeOriginalTokensToWords(block.originalTokens));
      }
    } else {
      allWords.push(...mergeOriginalTokensToWords(block.originalTokens));
    }
  }

  if (allWords.length === 0) return [];

  // Stage 3: Semantic & Breath-based Cue Segmentation
  const cueGroups = segmentWordsIntoGroups(allWords, options);

  // Stage 4: Balanced Line Wrapping
  const drafts: RawCueDraft[] = cueGroups.map((group) => {
    const speaker = group[0]?.speaker;
    const rawText = applyTrailingPeriodOption(joinWordUnits(group), options.keepTrailingPeriod);
    const prefix = formatSpeakerPrefix(speaker, options);
    const lines = wrapLines(
      prefix + rawText,
      options.maxLines,
      options.maxWidthPerLine,
      options.widthMode,
      options.balancedWrap
    );

    return {
      startMs: group[0].startMs,
      endMs: group[group.length - 1].endMs,
      lines,
      speaker,
      language: group[0]?.language,
      originalText: mode === 'original' ? rawText : undefined,
      translatedText: mode === 'translated' ? rawText : undefined,
    };
  });

  // Stage 5: Timing Polish & Strict Non-Overlap
  return polishCueTimings(drafts, options);
}
