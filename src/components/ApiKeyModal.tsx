import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  DEFAULT_SONIOX_BASE_URL,
  deleteFile,
  listAsyncModels,
  listFiles,
  SonioxApiError,
} from '../api/sonioxClient';
import { formatBytes } from '../lib/audioExtractor';
import type { SonioxFile } from '../types/soniox';

export function ApiKeyModal() {
  const {
    apiModalOpen,
    apiModalTab,
    closeApiModal,
    openApiModal,
    apiKey,
    keyStorageMode,
    apiBaseUrl,
    saveApiSettings,
    setApiConnected,
  } = useAppStore();

  const [keyInput, setKeyInput] = useState(apiKey);
  const [storageMode, setStorageMode] = useState<'local' | 'session'>(keyStorageMode);
  const [baseUrlInput, setBaseUrlInput] = useState(apiBaseUrl);
  const [showKey, setShowKey] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Remote files cleanup tab state
  const [files, setFiles] = useState<SonioxFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [deletingFiles, setDeletingFiles] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);

  useEffect(() => {
    if (apiModalOpen) {
      setKeyInput(apiKey);
      setStorageMode(keyStorageMode);
      setBaseUrlInput(apiBaseUrl);
      setTestResult(null);
      setFilesError(null);
      if (apiModalTab === 'files' && apiKey) {
        void handleFetchFiles(apiKey, apiBaseUrl);
      }
    }
  }, [apiModalOpen, apiModalTab, apiKey, keyStorageMode, apiBaseUrl]);

  if (!apiModalOpen) return null;

  async function handleTestConnection() {
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setTestResult({ ok: false, message: 'API 키를 먼저 입력해 주세요.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const models = await listAsyncModels(trimmed, baseUrlInput);
      saveApiSettings(trimmed, storageMode, baseUrlInput);
      setApiConnected(true, models);
      setTestResult({
        ok: true,
        message: `연결 성공! 사용 가능한 Async 모델 ${models.length}개를 불러왔습니다 (${models[0]?.id ?? 'stt-async-v6'}).`,
      });
    } catch (err) {
      setApiConnected(false);
      const msg =
        err instanceof SonioxApiError
          ? err.isAuthError
            ? '인증 실패 (401): API 키가 올바르지 않습니다.'
            : err.message
          : '연결 테스트에 실패했습니다.';
      setTestResult({ ok: false, message: msg });
    } finally {
      setTesting(false);
    }
  }

  function handleSaveOnly() {
    saveApiSettings(keyInput, storageMode, baseUrlInput);
    closeApiModal();
  }

  async function handleFetchFiles(keyOverride?: string, urlOverride?: string) {
    const k = (keyOverride ?? keyInput).trim();
    const u = urlOverride ?? baseUrlInput;
    if (!k) {
      setFilesError('파일 목록을 조회하려면 먼저 API 키를 입력해 주세요.');
      return;
    }
    setLoadingFiles(true);
    setFilesError(null);
    try {
      const list = await listFiles(k, u);
      setFiles(list);
      setSelectedIds(new Set());
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : '파일 목록 조회 실패');
    } finally {
      setLoadingFiles(false);
    }
  }

  async function handleDeleteSelectedFiles() {
    if (selectedIds.size === 0) return;
    setDeletingFiles(true);
    setFilesError(null);
    try {
      for (const id of selectedIds) {
        await deleteFile(keyInput.trim(), id, baseUrlInput);
      }
      await handleFetchFiles();
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : '일부 파일 삭제에 실패했습니다.');
    } finally {
      setDeletingFiles(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const totalRemoteSize = files.reduce((acc, f) => acc + (f.size || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={closeApiModal}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Soniox API 설정</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                키는 브라우저에만 저장되며 백엔드 서버로 전송되지 않습니다 (BYOK)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeApiModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-4 bg-slate-50/70 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={() => openApiModal('key')}
            className={`py-2.5 text-sm font-medium border-b-2 transition-colors ${
              apiModalTab === 'key'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            API 키 & 엔드포인트
          </button>
          <button
            type="button"
            onClick={() => {
              openApiModal('files');
              void handleFetchFiles();
            }}
            className={`py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              apiModalTab === 'files'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            Soniox 서버 파일 정리
          </button>
        </div>

        {apiModalTab === 'key' ? (
          <div className="p-5 space-y-4">
            {/* API Key Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium">Soniox API Key</label>
                <a
                  href="https://console.soniox.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  API 키 발급 (console.soniox.com)
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 pr-11 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label={showKey ? '숨기기' : '표시'}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Storage option */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                브라우저 저장 방식
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label
                  className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer text-xs transition-colors ${
                    storageMode === 'local'
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="storageMode"
                    checked={storageMode === 'local'}
                    onChange={() => setStorageMode('local')}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <div>
                    <div className="font-medium">이 브라우저에 기억하기</div>
                    <div className="text-slate-500 dark:text-slate-400">localStorage 영구 저장</div>
                  </div>
                </label>
                <label
                  className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer text-xs transition-colors ${
                    storageMode === 'session'
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="storageMode"
                    checked={storageMode === 'session'}
                    onChange={() => setStorageMode('session')}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <div>
                    <div className="font-medium">현재 탭에서만 유지</div>
                    <div className="text-slate-500 dark:text-slate-400">탭 종료 시 자동 삭제</div>
                  </div>
                </label>
              </div>
            </div>

            {/* Custom Base URL (CORS proxy fallback) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium">
                  API Base URL{' '}
                  <span className="text-xs font-normal text-slate-400">(선택 · CORS 프록시 대응)</span>
                </label>
                {baseUrlInput !== DEFAULT_SONIOX_BASE_URL && (
                  <button
                    type="button"
                    onClick={() => setBaseUrlInput(DEFAULT_SONIOX_BASE_URL)}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    기본값 복원
                  </button>
                )}
              </div>
              <input
                type="url"
                value={baseUrlInput}
                onChange={(e) => setBaseUrlInput(e.target.value)}
                placeholder={DEFAULT_SONIOX_BASE_URL}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
              />
            </div>

            {/* Test Result */}
            {testResult && (
              <div
                className={`flex items-start gap-2.5 rounded-xl p-3 text-xs ${
                  testResult.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {testing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                연결 테스트
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeApiModal}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleSaveOnly}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 text-sm font-medium shadow-xs"
                >
                  저장
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                계정에 남아있는 업로드 파일: <strong className="text-slate-800 dark:text-slate-200">{files.length}개</strong> ({formatBytes(totalRemoteSize)})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleFetchFiles()}
                  disabled={loadingFiles}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                  새로고침
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSelectedFiles()}
                  disabled={selectedIds.size === 0 || deletingFiles}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white px-3 py-1.5 text-xs font-medium"
                >
                  {deletingFiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  선택 삭제 ({selectedIds.size})
                </button>
              </div>
            </div>

            {filesError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300">
                {filesError}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
              {loadingFiles ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  파일 목록을 불러오는 중...
                </div>
              ) : files.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Soniox 서버에 보관 중인 파일이 없습니다.
                </div>
              ) : (
                files.map((f) => (
                  <label
                    key={f.id}
                    className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(f.id)}
                      onChange={() => toggleSelect(f.id)}
                      className="accent-indigo-600 rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate text-slate-800 dark:text-slate-200">
                        {f.filename || f.id}
                      </div>
                      <div className="text-slate-400">
                        {formatBytes(f.size || 0)} · {new Date(f.created_at).toLocaleString()}
                      </div>
                    </div>
                  </label>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
