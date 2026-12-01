import type { SubtitleCue, TranslationConfig, TranslationOutputMode } from '../types/soniox';

export function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function formatVttTimestamp(ms: number): string {
  return formatSrtTimestamp(ms).replace(',', '.');
}

export function parseTimestampToMs(input: string): number | null {
  const trimmed = input.trim();
  // Supports HH:MM:SS,mmm or HH:MM:SS.mmm or MM:SS,mmm
  const fullMatch = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (fullMatch) {
    const h = Number(fullMatch[1]);
    const m = Number(fullMatch[2]);
    const s = Number(fullMatch[3]);
    const ms = Number(fullMatch[4].padEnd(3, '0'));
    if (m >= 60 || s >= 60) return null;
    return h * 3_600_000 + m * 60_000 + s * 1000 + ms;
  }
  const shortMatch = trimmed.match(/^(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (shortMatch) {
    const m = Number(shortMatch[1]);
    const s = Number(shortMatch[2]);
    const ms = Number(shortMatch[3].padEnd(3, '0'));
    if (s >= 60) return null;
    return m * 60_000 + s * 1000 + ms;
  }
  return null;
}

export interface SrtExportOptions {
  lineEnding?: 'CRLF' | 'LF';
  bom?: boolean;
}

export function generateSrt(cues: SubtitleCue[], options: SrtExportOptions = {}): string {
  const eol = options.lineEnding === 'CRLF' ? '\r\n' : '\n';
  const body = cues
    .map((cue, idx) => {
      const text = cue.text.replace(/\r?\n/g, eol);
      return `${idx + 1}${eol}${formatSrtTimestamp(cue.startMs)} --> ${formatSrtTimestamp(cue.endMs)}${eol}${text}`;
    })
    .join(`${eol}${eol}`);

  const prefix = options.bom ? '﻿' : '';
  return body ? `${prefix}${body}${eol}` : prefix;
}

export function generateVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map((cue, idx) => {
      return `${idx + 1}\n${formatVttTimestamp(cue.startMs)} --> ${formatVttTimestamp(cue.endMs)}\n${cue.text}`;
    })
    .join('\n\n');

  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n';
}

export function generateTxt(
  cues: SubtitleCue[],
  options: { groupBySpeaker?: boolean; speakerNames?: Record<string, string> } = {}
): string {
  if (!options.groupBySpeaker) {
    return cues.map((c) => c.text.replace(/\n+/g, ' ')).join('\n');
  }

  const lines: string[] = [];
  let prevSpeaker: string | undefined;
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    const text = buffer.join(' ');
    if (prevSpeaker) {
      const name = options.speakerNames?.[prevSpeaker]?.trim() || `화자 ${prevSpeaker}`;
      lines.push(`[${name}] ${text}`);
    } else {
      lines.push(text);
    }
    buffer = [];
  };

  for (const cue of cues) {
    const cleanText = cue.text
      .replace(/^(\[[^\]]+\]|[^:\n]+:|-)\s+/, '')
      .replace(/\n+/g, ' ')
      .trim();

    if (cue.speaker !== prevSpeaker) {
      flush();
      prevSpeaker = cue.speaker;
    }
    if (cleanText) buffer.push(cleanText);
  }
  flush();

  return lines.join('\n\n');
}

export function stripFileExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) return filename;
  return filename.slice(0, idx);
}

export function buildExportFilename(
  originalFilename: string,
  ext: 'srt' | 'vtt' | 'txt' | 'json',
  hasTranslation: boolean,
  translationMode: TranslationOutputMode,
  translationConfig?: TranslationConfig
): string {
  const base = stripFileExtension(originalFilename || 'subtitle')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim() || 'subtitle';

  if (ext === 'json') {
    return `${base}.soniox.json`;
  }

  if (!hasTranslation || translationMode === 'original') {
    return `${base}.${ext}`;
  }

  if (translationMode === 'bilingual_orig_top' || translationMode === 'bilingual_trans_top') {
    return `${base}.bilingual.${ext}`;
  }

  const langSuffix =
    translationConfig?.type === 'one_way'
      ? translationConfig.target_language
      : translationConfig?.type === 'two_way'
        ? `${translationConfig.language_a}-${translationConfig.language_b}`
        : 'translated';

  return `${base}.${langSuffix}.${ext}`;
}
