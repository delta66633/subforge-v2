import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

// Single-threaded @ffmpeg/core build — works on GitHub Pages WITHOUT SharedArrayBuffer / COOP / COEP!
const FFMPEG_CORE_VERSION = '0.12.6';
const FFMPEG_CORE_CDN = `https://unpkg.com/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm`;

const SONIOX_DIRECT_AUDIO_EXTS = new Set([
  'mp3',
  'wav',
  'm4a',
  'aac',
  'flac',
  'ogg',
  'aiff',
  'amr',
  'asf',
]);

const SONIOX_DIRECT_VIDEO_EXTS = new Set(['mp4', 'webm']);

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

export function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx < 0) return '';
  return filename.slice(idx + 1).toLowerCase();
}

export function isAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return SONIOX_DIRECT_AUDIO_EXTS.has(getFileExtension(file.name));
}

export function isSonioxDirectlySupported(file: File): boolean {
  const ext = getFileExtension(file.name);
  return SONIOX_DIRECT_AUDIO_EXTS.has(ext) || SONIOX_DIRECT_VIDEO_EXTS.has(ext);
}

/**
 * Recommends client-side FFmpeg audio extraction for video files (especially > 25MB or non-mp4/webm)
 * and skips unnecessary transcoding for already-compact audio files.
 */
export function shouldRecommendExtraction(file: File): boolean {
  const ext = getFileExtension(file.name);
  const sizeMB = file.size / (1024 * 1024);

  // Unsupported video containers (.mov, .mkv, .avi, .m4v, etc.) MUST be extracted
  if (!isSonioxDirectlySupported(file)) return true;

  // Video files: strongly recommend extracting lightweight 16kHz MP3 audio
  if (!isAudioFile(file)) {
    return true;
  }

  // Large uncompressed audio (e.g., WAV/FLAC > 25MB) also benefits greatly from 16kHz MP3 extraction
  if ((ext === 'wav' || ext === 'flac' || ext === 'aiff') && sizeMB > 25) {
    return true;
  }

  return false;
}

export interface AudioExtractionResult {
  blob: Blob;
  filename: string;
  originalSize: number;
  extractedSize: number;
}

async function ensureFFmpegLoaded(onStatus?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) {
    return ffmpegInstance;
  }

  const ffmpeg = new FFmpeg();
  onStatus?.('FFmpeg.wasm (단일 스레드) 엔진 로드 중...');

  const coreURL = await toBlobURL(`${FFMPEG_CORE_CDN}/ffmpeg-core.js`, 'text/javascript');
  const wasmURL = await toBlobURL(`${FFMPEG_CORE_CDN}/ffmpeg-core.wasm`, 'application/wasm');

  await ffmpeg.load({ coreURL, wasmURL });
  ffmpegInstance = ffmpeg;
  ffmpegLoaded = true;
  return ffmpeg;
}

/**
 * Extracts 16kHz Mono 64kbps MP3 audio from any browser-readable video/audio file
 * using single-threaded @ffmpeg/core (GitHub Pages safe).
 */
export async function extractAudioToMp3(
  file: File,
  options: {
    onProgress?: (percent: number) => void;
    onStatus?: (message: string) => void;
    signal?: AbortSignal;
  } = {}
): Promise<AudioExtractionResult> {
  if (options.signal?.aborted) {
    throw new DOMException('오디오 추출이 취소되었습니다.', 'AbortError');
  }

  const ffmpeg = await ensureFFmpegLoaded(options.onStatus);

  const ext = getFileExtension(file.name) || 'bin';
  const inputName = `input_${Date.now()}.${ext}`;
  const outputName = `output_${Date.now()}.mp3`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    options.onProgress?.(pct);
  };

  const abortHandler = () => {
    try {
      ffmpeg.terminate();
      ffmpegInstance = null;
      ffmpegLoaded = false;
    } catch {
      // ignore
    }
  };

  ffmpeg.on('progress', progressHandler);
  options.signal?.addEventListener('abort', abortHandler, { once: true });

  try {
    options.onStatus?.('미디어 파일 메모리 로드 중...');
    const fileData = await fetchFile(file);
    await ffmpeg.writeFile(inputName, fileData);

    options.onStatus?.('경량 오디오(16kHz Mono MP3) 추출 중...');
    const exitCode = await ffmpeg.exec([
      '-i',
      inputName,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '64k',
      '-f',
      'mp3',
      outputName,
    ]);

    if (exitCode !== 0) {
      throw new Error(`FFmpeg 종료 코드 ${exitCode} — 오디오 트랙을 추출하지 못했습니다.`);
    }

    const outData = await ffmpeg.readFile(outputName);
    let bytes: Uint8Array<ArrayBuffer>;
    if (outData instanceof Uint8Array) {
      bytes = new Uint8Array(new ArrayBuffer(outData.byteLength));
      bytes.set(outData);
    } else {
      const encoded = new TextEncoder().encode(outData);
      bytes = new Uint8Array(new ArrayBuffer(encoded.byteLength));
      bytes.set(encoded);
    }

    const blob = new Blob([bytes], { type: 'audio/mpeg' });
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'audio';

    return {
      blob,
      filename: `${baseName}.extracted.mp3`,
      originalSize: file.size,
      extractedSize: blob.size,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    options.signal?.removeEventListener('abort', abortHandler);
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {
      // ignore
    }
    try {
      await ffmpeg.deleteFile(outputName);
    } catch {
      // ignore
    }
  }
}

export function probeMediaDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(isAudioFile(file) ? 'audio' : 'video');
    el.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      el.removeAttribute('src');
      el.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 6000);

    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(el.duration) ? el.duration : null;
      cleanup();
      resolve(dur);
    };

    el.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };

    el.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDurationHuman(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}시간 ${m}분 ${rem}초`;
  if (m > 0) return `${m}분 ${rem}초`;
  return `${rem}초`;
}
