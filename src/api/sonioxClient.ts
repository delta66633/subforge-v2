import {
  FALLBACK_ASYNC_MODELS,
  type SonioxFile,
  type SonioxModel,
  type SonioxTranscriptResponse,
  type SonioxTranscription,
  type StructuredContext,
  type TranscriptionRequestConfig,
} from '../types/soniox';

export const DEFAULT_SONIOX_BASE_URL = 'https://api.soniox.com/v1';

export class SonioxApiError extends Error {
  status?: number;
  errorType?: string;
  isAuthError: boolean;
  isLimitExceeded: boolean;
  isCorsOrNetworkError: boolean;
  isAborted: boolean;

  constructor(
    message: string,
    opts: {
      status?: number;
      errorType?: string;
      isCorsOrNetworkError?: boolean;
      isAborted?: boolean;
    } = {}
  ) {
    super(message);
    this.name = 'SonioxApiError';
    this.status = opts.status;
    this.errorType = opts.errorType;
    this.isAuthError = opts.status === 401 || opts.errorType === 'unauthenticated';
    this.isLimitExceeded = opts.status === 429 || opts.errorType === 'limit_exceeded';
    this.isCorsOrNetworkError = Boolean(opts.isCorsOrNetworkError);
    this.isAborted = Boolean(opts.isAborted);
  }
}

export function normalizeBaseUrl(baseUrl?: string): string {
  const trimmed = (baseUrl ?? '').trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_SONIOX_BASE_URL;
}

async function parseErrorResponse(res: Response): Promise<SonioxApiError> {
  let errorType: string | undefined;
  let errorMessage = `HTTP ${res.status} ${res.statusText}`;

  try {
    const data = await res.json();
    errorType = data?.error_type ?? data?.error?.type ?? data?.code;
    errorMessage =
      data?.message ?? data?.error_message ?? data?.error?.message ?? data?.detail ?? errorMessage;
  } catch {
    try {
      const text = await res.text();
      if (text) errorMessage = text.slice(0, 300);
    } catch {
      // ignore
    }
  }

  return new SonioxApiError(errorMessage, {
    status: res.status,
    errorType,
  });
}

async function fetchJson<T>(
  url: string,
  apiKey: string,
  init: RequestInit = {}
): Promise<T> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw await parseErrorResponse(res);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } catch (err) {
    if (err instanceof SonioxApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SonioxApiError('작업이 취소되었습니다.', { isAborted: true });
    }
    throw new SonioxApiError(
      err instanceof Error
        ? `네트워크 연결 실패 (CORS 또는 인터넷 연결을 확인하세요): ${err.message}`
        : '네트워크 연결에 실패했습니다.',
      { isCorsOrNetworkError: true }
    );
  }
}

export async function listAsyncModels(
  apiKey: string,
  baseUrl?: string,
  signal?: AbortSignal
): Promise<SonioxModel[]> {
  const url = `${normalizeBaseUrl(baseUrl)}/models`;
  const data = await fetchJson<{ models?: SonioxModel[] } | SonioxModel[]>(url, apiKey, {
    method: 'GET',
    signal,
  });

  const rawList = Array.isArray(data) ? data : (data?.models ?? []);
  const asyncModels = rawList.filter(
    (m) =>
      typeof m.id === 'string' &&
      (m.id.startsWith('stt-async') || m.type === 'async' || m.id.includes('async'))
  );

  if (asyncModels.length === 0) {
    return FALLBACK_ASYNC_MODELS;
  }

  // Sort newest version first (e.g., stt-async-v6 before stt-async-v5)
  return asyncModels.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
}

export function uploadFileWithProgress(
  apiKey: string,
  file: Blob,
  filename: string,
  options: {
    baseUrl?: string;
    onProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<SonioxFile> {
  return new Promise((resolve, reject) => {
    const url = `${normalizeBaseUrl(options.baseUrl)}/files`;
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${apiKey.trim()}`);

    const onAbort = () => {
      xhr.abort();
      reject(new SonioxApiError('업로드가 취소되었습니다.', { isAborted: true }));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && options.onProgress) {
        const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
        options.onProgress(pct, ev.loaded, ev.total);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as SonioxFile);
        } catch {
          reject(new SonioxApiError('파일 업로드 응답을 해석할 수 없습니다.', { status: xhr.status }));
        }
      } else {
        let errorType: string | undefined;
        let msg = `업로드 실패 (HTTP ${xhr.status})`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          errorType = errJson?.error_type ?? errJson?.error?.type;
          msg = errJson?.message ?? errJson?.error_message ?? errJson?.error?.message ?? msg;
        } catch {
          if (xhr.responseText) msg = xhr.responseText.slice(0, 240);
        }
        reject(new SonioxApiError(msg, { status: xhr.status, errorType }));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new SonioxApiError(
          '파일 업로드 중 네트워크 또는 CORS 오류가 발생했습니다. API 설정에서 Custom Base URL을 확인해 주세요.',
          { isCorsOrNetworkError: true }
        )
      );
    };

    xhr.onabort = () => {
      cleanup();
    };

    const formData = new FormData();
    formData.append('file', file, filename);
    xhr.send(formData);
  });
}

export function buildStructuredContextPayload(
  ctx: TranscriptionRequestConfig['context']
): StructuredContext | undefined {
  const general = ctx.general
    .map((g) => ({ key: g.key.trim(), value: g.value.trim() }))
    .filter((g) => g.key.length > 0 && g.value.length > 0);
  const text = ctx.text.trim();
  const terms = ctx.terms.map((t) => t.trim()).filter(Boolean);
  const translation_terms = ctx.translation_terms
    .map((t) => ({ source: t.source.trim(), target: t.target.trim() }))
    .filter((t) => t.source.length > 0 && t.target.length > 0);

  if (
    general.length === 0 &&
    !text &&
    terms.length === 0 &&
    translation_terms.length === 0
  ) {
    return undefined;
  }

  const payload: StructuredContext = {};
  if (general.length > 0) payload.general = general;
  if (text) payload.text = text;
  if (terms.length > 0) payload.terms = terms;
  if (translation_terms.length > 0) payload.translation_terms = translation_terms;
  return payload;
}

export async function createTranscription(
  apiKey: string,
  config: TranscriptionRequestConfig,
  source: { file_id: string } | { audio_url: string },
  baseUrl?: string,
  signal?: AbortSignal
): Promise<SonioxTranscription> {
  const url = `${normalizeBaseUrl(baseUrl)}/transcriptions`;

  const body: Record<string, unknown> = {
    model: config.model || 'stt-async-v6',
    ...source,
    enable_speaker_diarization: config.enable_speaker_diarization,
    enable_language_identification: config.enable_language_identification,
  };

  if (config.language_hints.length > 0) {
    body.language_hints = config.language_hints;
    if (config.language_hints_strict) {
      body.language_hints_strict = true;
    }
  }

  if (config.translation.type === 'one_way') {
    body.translation = {
      type: 'one_way',
      target_language: config.translation.target_language,
    };
  } else if (config.translation.type === 'two_way') {
    body.translation = {
      type: 'two_way',
      language_a: config.translation.language_a,
      language_b: config.translation.language_b,
    };
  }

  const contextPayload = buildStructuredContextPayload(config.context);
  if (contextPayload) {
    body.context = contextPayload;
  }

  const refId = config.client_reference_id.trim();
  if (refId) {
    body.client_reference_id = refId.slice(0, 256);
  }

  return fetchJson<SonioxTranscription>(url, apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

export async function getTranscription(
  apiKey: string,
  transcriptionId: string,
  baseUrl?: string,
  signal?: AbortSignal
): Promise<SonioxTranscription> {
  const url = `${normalizeBaseUrl(baseUrl)}/transcriptions/${encodeURIComponent(transcriptionId)}`;
  return fetchJson<SonioxTranscription>(url, apiKey, {
    method: 'GET',
    signal,
  });
}

export async function getTranscriptionUsage(
  apiKey: string,
  job: { transcriptionId: string; usageReferenceId?: string; createdAt: number; model: string },
  baseUrl?: string,
  signal?: AbortSignal,
): Promise<{ audioDurationMs: number; actualCostUsd: string } | undefined> {
  const timeout = AbortSignal.timeout(7_000);
  const lookupSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const path = `${normalizeBaseUrl(baseUrl)}/usage-logs`;
  const dayMs = 86_400_000;

  try {
    for (const delay of [0, 800, 1_800]) {
      if (delay) await sleep(delay, lookupSignal);
      const now = Date.now();
      const query = new URLSearchParams({
        start_time: new Date(Math.max(now - 30 * dayMs, Math.min(job.createdAt, now) - 60_000)).toISOString(),
        end_time: new Date(now + 60_000).toISOString(),
        sort: 'end_time_desc',
        limit: '100',
      });

      do {
        const page = await fetchJson<{
          usage_logs: Array<{
            uuid: string;
            request_scope: string;
            client_reference_id: string;
            model: string;
            cost_usd: string;
            input_audio_duration_ms: number;
          }>;
          next_page_cursor?: string | null;
        }>(`${path}?${query}`, apiKey, { signal: lookupSignal });

        const entry = page?.usage_logs?.find((item) =>
          item.request_scope === 'api' && item.model === job.model &&
          (item.uuid === job.transcriptionId ||
            (job.usageReferenceId && item.client_reference_id === job.usageReferenceId)),
        );
        if (entry && typeof entry.cost_usd === 'string' && /^\d+(?:\.\d+)?$/.test(entry.cost_usd)) {
          return {
            actualCostUsd: entry.cost_usd,
            audioDurationMs: entry.input_audio_duration_ms,
          };
        }

        const next = page?.next_page_cursor;
        if (!next || next === query.get('cursor')) break;
        query.set('cursor', next);
      } while (!lookupSignal.aborted);
    }
  } catch {
    // Billing lookup is optional. Restricted keys and unavailable logs can still use the estimate.
    return undefined;
  }
  return undefined;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new SonioxApiError('작업이 취소되었습니다.', { isAborted: true }));
      return;
    }
    const timer = window.setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new SonioxApiError('작업이 취소되었습니다.', { isAborted: true }));
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

/**
 * Adaptive polling (1.5s -> 3s -> 5s) with up to 3 automatic retries on transient network failure.
 */
export async function pollTranscriptionUntilDone(
  apiKey: string,
  transcriptionId: string,
  options: {
    baseUrl?: string;
    onUpdate?: (job: SonioxTranscription, attempt: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<SonioxTranscription> {
  const intervals = [1500, 2000, 3000, 4000, 5000];
  let attempt = 0;
  let consecutiveNetworkErrors = 0;

  while (true) {
    if (options.signal?.aborted) {
      throw new SonioxApiError('작업이 취소되었습니다.', { isAborted: true });
    }

    try {
      const statusObj = await getTranscription(
        apiKey,
        transcriptionId,
        options.baseUrl,
        options.signal
      );
      consecutiveNetworkErrors = 0;
      options.onUpdate?.(statusObj, attempt);

      if (statusObj.status === 'completed') {
        return statusObj;
      }
      if (statusObj.status === 'error') {
        throw new SonioxApiError(
          statusObj.error_message ||
            `음성 인식 처리 중 오류가 발생했습니다 (${statusObj.error_type ?? 'unknown'})`,
          { errorType: statusObj.error_type }
        );
      }
    } catch (err) {
      if (err instanceof SonioxApiError) {
        if (err.isAborted || !err.isCorsOrNetworkError) {
          throw err;
        }
        consecutiveNetworkErrors++;
        if (consecutiveNetworkErrors > 3) {
          throw err;
        }
        // Backoff before retrying network error
        await sleep(1500 * consecutiveNetworkErrors, options.signal);
        continue;
      }
      throw err;
    }

    const delay = intervals[Math.min(attempt, intervals.length - 1)];
    attempt++;
    await sleep(delay, options.signal);
  }
}

export async function getTranscript(
  apiKey: string,
  transcriptionId: string,
  baseUrl?: string,
  signal?: AbortSignal
): Promise<SonioxTranscriptResponse> {
  const url = `${normalizeBaseUrl(baseUrl)}/transcriptions/${encodeURIComponent(transcriptionId)}/transcript`;
  return fetchJson<SonioxTranscriptResponse>(url, apiKey, {
    method: 'GET',
    signal,
  });
}

export async function deleteTranscription(
  apiKey: string,
  transcriptionId: string,
  baseUrl?: string
): Promise<void> {
  const url = `${normalizeBaseUrl(baseUrl)}/transcriptions/${encodeURIComponent(transcriptionId)}`;
  await fetchJson<void>(url, apiKey, { method: 'DELETE' });
}

export async function deleteFile(
  apiKey: string,
  fileId: string,
  baseUrl?: string
): Promise<void> {
  const url = `${normalizeBaseUrl(baseUrl)}/files/${encodeURIComponent(fileId)}`;
  await fetchJson<void>(url, apiKey, { method: 'DELETE' });
}

export async function listFiles(
  apiKey: string,
  baseUrl?: string,
  signal?: AbortSignal
): Promise<SonioxFile[]> {
  const url = `${normalizeBaseUrl(baseUrl)}/files`;
  const data = await fetchJson<{ files?: SonioxFile[] } | SonioxFile[]>(url, apiKey, {
    method: 'GET',
    signal,
  });
  return Array.isArray(data) ? data : (data?.files ?? []);
}

/**
 * Rough token estimator for StructuredContext (Soniox limit: 8,000 tokens).
 */
export function estimateContextTokens(ctx: TranscriptionRequestConfig['context']): number {
  let chars = 0;
  for (const g of ctx.general) {
    chars += g.key.length + g.value.length + 4;
  }
  chars += ctx.text.length;
  for (const t of ctx.terms) {
    chars += t.length + 2;
  }
  for (const tt of ctx.translation_terms) {
    chars += tt.source.length + tt.target.length + 4;
  }
  // CJK text averages ~1.5 chars/token, English ~4 chars/token; conservative ~2.2 chars/token estimate
  return Math.ceil(chars / 2.2);
}
