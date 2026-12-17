import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { LibraryDTO, StatusDTO, TypeFilter } from '../../shared/types';
import { searchLibraryNotes, type SearchResult } from '../../shared/search';
import { api, ApiError, errorMessage } from './api';
import { formatTime, rootIdOf, trimReason } from './format';
import { Banner, deriveBanner, type BannerActionKind } from './components/Banners';
import { ApiKeyDialog, ClearCacheDialog, SettingsDialog } from './components/Dialogs';
import { BootSkeleton, FirstRunView, FullScreenError } from './components/FirstRun';
import { FolderTree } from './components/FolderTree';
import { NoteListPane } from './components/NoteList';
import { Reader } from './components/Reader';
import { Toast, type Notice } from './components/Toast';
import { TopBar } from './components/TopBar';
import type { DialogState, KeySubmitError, Selection } from './uiTypes';

const SEARCH_DEBOUNCE_MS = 300;
const POLL_INTERVAL_MS = 500;
const SLOW_LOADING_MS = 150;
const NOTICE_MS = 4200;

type BootState = 'loading' | 'done' | 'error';
type BootError = { title: string; message: string };

export default function App() {
  /* ---------- 启动与本地数据 ---------- */
  const [boot, setBoot] = useState<BootState>('loading');
  const [bootError, setBootError] = useState<BootError | null>(null);
  const [slowLoading, setSlowLoading] = useState(false);
  const [status, setStatus] = useState<StatusDTO | null>(null);
  const [library, setLibrary] = useState<LibraryDTO | null>(null);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  /* ---------- 目录、阅读与搜索 ---------- */
  const [selection, setSelection] = useState<Selection>({ kind: 'all' });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [onlyCurrentDir, setOnlyCurrentDir] = useState(false);

  /* ---------- 弹窗与提示 ---------- */
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [dismissedBannerSig, setDismissedBannerSig] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [refreshBusy, setRefreshBusy] = useState(false);

  /* ---------- 可变引用（避免异步/轮询闭包读到旧状态） ---------- */
  const bootRunRef = useRef(0);
  const statusRef = useRef<StatusDTO | null>(null);
  const libraryRef = useRef<LibraryDTO | null>(null);
  const statusRequestSeqRef = useRef(0);
  const appliedStatusSeqRef = useRef(0);
  const bootDoneRef = useRef(false);
  const hadLibraryRef = useRef(false);
  const refreshingRef = useRef(false);
  const autoSyncRef = useRef(false);
  const noticeSeqRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  /* ============================================================
   * 基础工具
   * ============================================================ */

  function showNotice(kind: Notice['kind'], text: string): void {
    noticeSeqRef.current += 1;
    setNotice({ id: noticeSeqRef.current, kind, text });
  }

  async function refreshStatus(): Promise<StatusDTO | null> {
    const seq = ++statusRequestSeqRef.current;
    try {
      const next = await api.getStatus();
      applyStatus(next, seq);
      return next;
    } catch {
      return null;
    }
  }

  async function refetchLibrary(): Promise<LibraryDTO | null> {
    try {
      const next = await api.getLibrary();
      libraryRef.current = next;
      setLibrary(next);
      setLibraryError(null);
      return next;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_snapshot') {
        libraryRef.current = null;
        setLibrary(null);
        setSelectedNoteId(null);
        setExpanded(new Set());
        await refreshStatus();
        if (libraryRef.current === null && statusRef.current?.snapshot.exists) {
          setLibraryError('本地快照暂不可用，请稍后重试。');
        }
        return null;
      }
      const message = trimReason(errorMessage(err, '读取本地数据失败'));
      if (libraryRef.current === null) {
        setLibraryError(`${message}。请稍后重试。`);
      } else {
        showNotice('error', `本地数据刷新失败：${message}。`);
      }
      return null;
    }
  }

  /**
   * 应用服务端状态（带请求代次防乱序）：
   * - 同步成功后 lastSuccessAt 变化 → 重新拉取 /api/library；
   * - 同步运行结束 → 轻提示；之后由 library 协调逻辑尽量保留选中目录/笔记。
   */
  function applyStatus(next: StatusDTO, seq: number): void {
    if (seq < appliedStatusSeqRef.current) return;
    appliedStatusSeqRef.current = seq;
    const prev = statusRef.current;
    statusRef.current = next;
    setStatus(next);
    if (!bootDoneRef.current) return;

    const prevAt = prev?.snapshot.lastSuccessAt ?? null;
    const nextAt = next.snapshot.lastSuccessAt ?? null;
    const wasRunning = prev?.sync.state === 'running';

    if (next.snapshot.exists && nextAt !== null && nextAt !== prevAt) {
      void refetchLibrary();
    }
    if (wasRunning && next.sync.state === 'idle' && next.snapshot.exists) {
      if (nextAt !== null && nextAt !== prevAt) showNotice('success', '同步完成，本地副本已更新。');
      else showNotice('success', '同步完成，已是最新。');
    }
  }

  /* ============================================================
   * 启动：并行取 status + library；150ms 内未就绪先骨架后提示
   * ============================================================ */

  async function runBoot(): Promise<void> {
    const runId = ++bootRunRef.current;
    const current = () => runId === bootRunRef.current;
    bootDoneRef.current = false;
    setBoot('loading');
    setBootError(null);
    setSlowLoading(false);

    const slowTimer = window.setTimeout(() => {
      // 只有「已确认有快照、但 library 还没到」才显示「正在加载本地数据…」；
      // status 先到并立即写入 state，因此这条慢加载提示是可达的。
      if (current()) setSlowLoading(true);
    }, SLOW_LOADING_MS);

    // 并行发出两个请求，但先应用 status：即使 library 慢，也能在 150ms 后显示加载提示。
    const statusPromise = api.getStatus().then(
      (value) => ({ ok: true as const, value }),
      (reason: unknown) => ({ ok: false as const, reason })
    );
    const libraryPromise = api.getLibrary().then(
      (value) => ({ ok: true as const, value }),
      (reason: unknown) => ({ ok: false as const, reason })
    );

    const statusSeq = ++statusRequestSeqRef.current;
    const statusResult = await statusPromise;
    if (!current()) {
      window.clearTimeout(slowTimer);
      return;
    }
    if (!statusResult.ok) {
      window.clearTimeout(slowTimer);
      const message = trimReason(errorMessage(statusResult.reason, '无法获取本地服务状态'));
      setBootError({ title: '无法连接本地服务', message: `${message}。请确认本地服务已启动后重试。` });
      setBoot('error');
      return;
    }

    let nextStatus = statusResult.value;
    if (statusSeq >= appliedStatusSeqRef.current) {
      appliedStatusSeqRef.current = statusSeq;
      statusRef.current = nextStatus;
      setStatus(nextStatus);
    }

    const libraryResult = await libraryPromise;
    if (!current()) {
      window.clearTimeout(slowTimer);
      return;
    }
    window.clearTimeout(slowTimer);

    let nextLibrary: LibraryDTO | null = null;
    let nextLibraryError: string | null = null;

    if (nextStatus.snapshot.exists) {
      if (libraryResult.ok) {
        nextLibrary = libraryResult.value;
      } else if (libraryResult.reason instanceof ApiError && libraryResult.reason.code === 'no_snapshot') {
        // 状态与快照短暂不一致：按无快照处理，再取一次状态确认，避免卡在加载。
        try {
          const refreshed = await api.getStatus();
          if (current()) {
            const seq = ++statusRequestSeqRef.current;
            if (seq >= appliedStatusSeqRef.current) {
              appliedStatusSeqRef.current = seq;
              statusRef.current = refreshed;
              setStatus(refreshed);
              nextStatus = refreshed;
            }
          }
        } catch {
          // 保留原状态，下面按错误处理
        }
        if (nextStatus.snapshot.exists) {
          nextLibraryError = '本地快照暂不可用，请稍后重试。';
        }
      } else {
        const message = trimReason(errorMessage(libraryResult.reason, '读取本地数据失败'));
        nextLibraryError = `${message}。请稍后重试。`;
      }
    }

    if (!current()) return;
    if (nextLibraryError) {
      setBootError({ title: '无法读取本地数据', message: nextLibraryError });
      setBoot('error');
      return;
    }

    libraryRef.current = nextLibrary;
    setLibrary(nextLibrary);
    setLibraryError(null);
    bootDoneRef.current = true;
    setBoot('done');
  }

  useEffect(() => {
    void runBoot();
    return () => {
      // 卸载/严格模式重挂时使旧启动流程失效
      bootRunRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ============================================================
   * 轮询：仅当 sync.state === 'running' 时每 ~500ms 拉一次 /api/status
   * ============================================================ */

  const syncState = status?.sync.state;
  useEffect(() => {
    if (boot !== 'done' || syncState !== 'running') return;
    let cancelled = false;
    let timer = 0;
    const tick = async (): Promise<void> => {
      if (cancelled) return;
      const seq = ++statusRequestSeqRef.current;
      try {
        const next = await api.getStatus();
        if (!cancelled) applyStatus(next, seq);
      } catch {
        // 同步运行期间的瞬时读取失败不打断轮询、不弹提示
      }
      if (!cancelled) {
        timer = window.setTimeout(() => {
          void tick();
        }, POLL_INTERVAL_MS);
      }
    };
    timer = window.setTimeout(() => {
      void tick();
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boot, syncState]);

  /* ============================================================
   * 轻提示自动消失
   * ============================================================ */

  useEffect(() => {
    if (!notice) return;
    const id = notice.id;
    const timer = window.setTimeout(() => {
      setNotice((current) => (current && current.id === id ? null : current));
    }, NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /* ============================================================
   * 搜索防抖（300ms）；回车立即应用；清空/× 立即退出并重置筛选
   * ============================================================ */

  useEffect(() => {
    if (searchInput.trim() === '') {
      setAppliedQuery('');
      setTypeFilter('all');
      setOnlyCurrentDir(false);
      return;
    }
    if (searchInput === appliedQuery) return;
    const timer = window.setTimeout(() => {
      setAppliedQuery(searchInput);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, appliedQuery]);

  const searchActive = searchInput.trim().length > 0 && appliedQuery.trim().length > 0;

  function exitSearch(): void {
    setSearchInput('');
    setAppliedQuery('');
    setTypeFilter('all');
    setOnlyCurrentDir(false);
  }

  function handleSearchInputChange(value: string): void {
    setSearchInput(value);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (searchInput.trim() === '') exitSearch();
      else setAppliedQuery(searchInput);
    } else if (event.key === 'Escape') {
      if (searchInput !== '' || appliedQuery !== '') {
        event.preventDefault();
        exitSearch();
      }
    }
  }

  function handleClearSearch(): void {
    exitSearch();
    searchInputRef.current?.focus();
  }

  /* ============================================================
   * 目录/笔记选择与 library 变化后的保留逻辑
   * ============================================================ */

  const rootId = rootIdOf(library);
  const folderIds = useMemo(() => new Set((library?.folders ?? []).map((folder) => folder.id)), [library]);
  const selectionValid = selection.kind === 'all' || selection.folderId === rootId || folderIds.has(selection.folderId);
  const effectiveSelection: Selection = selection.kind === 'folder' && !selectionValid ? { kind: 'all' } : selection;
  const effectiveFolderId = effectiveSelection.kind === 'folder' ? effectiveSelection.folderId : null;

  useEffect(() => {
    if (!library) {
      hadLibraryRef.current = false;
      setExpanded(new Set());
      setSelectedNoteId(null);
      setSelection({ kind: 'all' });
      setSearchInput('');
      setAppliedQuery('');
      setTypeFilter('all');
      setOnlyCurrentDir(false);
      return;
    }
    const libRootId = rootIdOf(library);
    const validFolderIds = new Set(library.folders.map((folder) => folder.id));
    const firstLoad = !hadLibraryRef.current;
    hadLibraryRef.current = true;

    setExpanded((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (id === libRootId || validFolderIds.has(id)) next.add(id);
      }
      if (firstLoad) next.add(libRootId);
      return next;
    });

    setSelection((prev) => {
      if (prev.kind === 'all') return prev;
      if (prev.folderId === libRootId || validFolderIds.has(prev.folderId)) return prev;
      return { kind: 'all' };
    });
    if (selection.kind === 'folder' && selection.folderId !== libRootId && !validFolderIds.has(selection.folderId)) {
      setOnlyCurrentDir(false);
    }
    setSelectedNoteId((prev) => (prev !== null && library.notes.some((note) => note.id === prev) ? prev : null));
    // 仅在 library 更新时校验；selection 由当前渲染闭包读取
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library]);

  function handleSelect(next: Selection): void {
    setSelection(next);
    if (next.kind === 'all') {
      setOnlyCurrentDir(false);
      return;
    }
    const lib = libraryRef.current;
    if (!lib) return;
    const libRootId = rootIdOf(lib);
    const hasChildren = lib.folders.some((folder) => folder.id !== libRootId && folder.parentId === next.folderId);
    if (hasChildren) {
      setExpanded((prev) => (prev.has(next.folderId) ? prev : new Set(prev).add(next.folderId)));
    }
  }

  function handleToggleFolder(folderId: string): void {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }

  const handleOpenNote = useCallback((noteId: string): void => {
    setSelectedNoteId(noteId);
  }, []);

  const selectedNote = selectedNoteId && library ? library.notes.find((note) => note.id === selectedNoteId) ?? null : null;

  /* ============================================================
   * 本地搜索：只用 GET /api/library 的内存数据 + shared/search.ts
   * ============================================================ */

  const searchParentId = onlyCurrentDir && effectiveFolderId !== null ? effectiveFolderId : null;
  const searchResult = useMemo<SearchResult | null>(() => {
    if (!library || !searchActive) return null;
    return searchLibraryNotes(library.notes, appliedQuery, {
      typeFilter,
      onlyParentId: searchParentId
    });
  }, [library, searchActive, appliedQuery, typeFilter, searchParentId]);

  /* ============================================================
   * 手动刷新（⟳ / 重试 / S4 立即刷新 / 设置重新同步）
   * ============================================================ */

  async function handleRefresh(): Promise<void> {
    if (refreshingRef.current) return;
    const current = statusRef.current;
    if (current?.sync.state === 'running') return;
    if (!current?.keyConfigured) {
      showNotice('info', '尚未配置 API Key，请先设置 API Key 后再刷新。');
      setDialog({ kind: 'apiKey', returnTo: null });
      return;
    }
    refreshingRef.current = true;
    setRefreshBusy(true);
    try {
      const res = await api.startSync();
      const seq = ++statusRequestSeqRef.current;
      applyStatus(res.status, seq);
      void refreshStatus();
    } catch (err) {
      const message = trimReason(errorMessage(err, '无法开始同步'));
      showNotice('error', `无法开始同步：${message}。`);
      if (err instanceof ApiError && err.code === 'no_key') {
        setDialog({ kind: 'apiKey', returnTo: null });
      }
      void refreshStatus();
    } finally {
      refreshingRef.current = false;
      setRefreshBusy(false);
    }
  }

  /* ============================================================
   * 弹窗与凭据
   * ============================================================ */

  function closeDialog(): void {
    setDialog((current) => {
      if ((current.kind === 'apiKey' || current.kind === 'clear') && current.returnTo === 'settings') {
        return { kind: 'settings' };
      }
      return { kind: 'none' };
    });
  }

  useEffect(() => {
    if (!library && (dialog.kind === 'settings' || dialog.kind === 'clear')) {
      setDialog({ kind: 'none' });
    }
  }, [library, dialog.kind]);

  function openApiKeyDialog(): void {
    setDialog({ kind: 'apiKey', returnTo: null });
  }

  function handleSettingsResync(): void {
    const current = statusRef.current;
    if (current?.sync.state === 'running' || refreshingRef.current) return;
    if (!current?.keyConfigured) {
      showNotice('info', '尚未配置 API Key，请先设置 API Key 后再同步。');
      setDialog({ kind: 'apiKey', returnTo: 'settings' });
      return;
    }
    setDialog({ kind: 'none' });
    void handleRefresh();
  }

  async function handleSaveKey(rawKey: string): Promise<KeySubmitError | null> {
    const apiKey = rawKey.trim();
    if (!apiKey) {
      return { message: '请输入 API Key', detail: '请先粘贴有效的 API Key 再保存。' };
    }
    try {
      const res = await api.saveKey(apiKey);
      const seq = ++statusRequestSeqRef.current;
      applyStatus(res.status, seq);
      autoSyncRef.current = false;
      setDialog({ kind: 'none' });
      showNotice('success', res.status.sync.state === 'running' ? 'API Key 已保存，正在同步…' : 'API Key 已保存。');
      void refreshStatus();
      return null;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 0) {
          const message = trimReason(err.message, '无法连接本地服务');
          return {
            message: `${message}。`,
            detail: '未能完成保存，请确认本地服务正在运行后重试。'
          };
        }
        const message = /[。！？.!?]$/.test(err.message) ? err.message : `${err.message}。`;
        if (err.code === 'invalid_key') {
          return { message, detail: '该 Key 未被接受，未保存到 Windows 凭据管理器。' };
        }
        if (err.code === 'cloud_unreachable') {
          return { message, detail: '该 Key 未被接受，未保存到 Windows 凭据管理器。' };
        }
        return { message, detail: '该 Key 未被接受，未保存到 Windows 凭据管理器。' };
      }
      return { message: '保存 API Key 失败。', detail: '该 Key 未被接受，请稍后重试。' };
    }
  }

  async function handleClearCache(): Promise<KeySubmitError | null> {
    try {
      const res = await api.clearCache();
      // 清空成功：立即关闭弹窗与当前阅读、清空内存 library，回到首次同步流程。
      setDialog({ kind: 'none' });
      autoSyncRef.current = false;
      libraryRef.current = null;
      setLibrary(null);
      setLibraryError(null);
      setSelectedNoteId(null);
      setSelection({ kind: 'all' });
      setExpanded(new Set());
      setSearchInput('');
      setAppliedQuery('');
      setTypeFilter('all');
      setOnlyCurrentDir(false);
      setDismissedBannerSig(null);

      const seq = ++statusRequestSeqRef.current;
      applyStatus(res.status, seq);
      showNotice('success', '本地缓存已清空。');

      // 不单靠本地状态：再取一次 status；若同步极快已完成，补取 library。
      let latest: StatusDTO = res.status;
      try {
        const fresh = await api.getStatus();
        const freshSeq = ++statusRequestSeqRef.current;
        applyStatus(fresh, freshSeq);
        latest = fresh;
      } catch {
        latest = res.status;
      }
      if (latest.snapshot.exists) {
        await refetchLibrary();
      }
      return null;
    } catch (err) {
      if (err instanceof ApiError) {
        const message = /[。！？.!?]$/.test(err.message) ? err.message : `${err.message}。`;
        return {
          message,
          detail: err.status > 0 ? '本地缓存未被清空，请稍后重试。' : '未能完成清空，请确认本地服务正在运行后重试。'
        };
      }
      return { message: '清空本地缓存失败。', detail: '本地缓存未被清空，请稍后重试。' };
    }
  }

  /* ============================================================
   * 启动后若已配置 Key、无快照且空闲：兜底自动触发一次同步
   * （契约要求后端启动/清空后自动同步；这里只做一次、不循环重试）
   * ============================================================ */

  useEffect(() => {
    if (boot !== 'done' || !status) return;
    if (library || status.snapshot.exists) {
      autoSyncRef.current = false;
      return;
    }
    if (!status.keyConfigured) {
      autoSyncRef.current = false;
      return;
    }
    if (status.sync.state !== 'idle' || autoSyncRef.current) return;
    autoSyncRef.current = true;
    void handleRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boot, library, status]);

  /* ============================================================
   * 派生展示数据
   * ============================================================ */

  const lastSuccessAt = status?.snapshot.lastSuccessAt ?? library?.syncedAt ?? null;
  const syncRunning = status?.sync.state === 'running';
  const failedCount = status?.snapshot.failedCount ?? library?.counts.failedNotes ?? 0;
  const slowBoot = boot === 'loading' && slowLoading && status?.snapshot.exists === true && !library;

  function handleBannerAction(kind: BannerActionKind): void {
    if (!status || !library) return;
    if (kind === 'dismiss') {
      const banner = deriveBanner(status, lastSuccessAt, dismissedBannerSig);
      if (banner) setDismissedBannerSig(banner.signature);
      return;
    }
    if (kind === 'retry') {
      void handleRefresh();
      return;
    }
    openApiKeyDialog();
  }

  /* ============================================================
   * 渲染
   * ============================================================ */

  let screen: ReactNode = null;

  if (boot === 'loading') {
    screen = <BootSkeleton slow={slowBoot} />;
  } else if (boot === 'error') {
    screen = (
      <FullScreenError
        title={bootError?.title ?? '无法连接本地服务'}
        message={bootError?.message ?? '请确认本地服务已启动后重试。'}
        onRetry={() => {
          void runBoot();
        }}
      />
    );
  } else if (!status) {
    screen = <BootSkeleton slow={false} />;
  } else if (!library) {
    if (!status.snapshot.exists) {
      screen = (
        <FirstRunView
          status={status}
          onOpenApiKey={openApiKeyDialog}
          onRetry={() => {
            void handleRefresh();
          }}
          retryBusy={refreshBusy}
        />
      );
    } else if (libraryError) {
      screen = (
        <FullScreenError
          title="无法读取本地数据"
          message={libraryError}
          onRetry={() => {
            setLibraryError(null);
            void refetchLibrary();
          }}
        />
      );
    } else {
      screen = <BootSkeleton slow />;
    }
  } else {
    const banner = deriveBanner(status, lastSuccessAt, dismissedBannerSig);
    const onlyCurrentDirChecked = onlyCurrentDir && effectiveSelection.kind === 'folder';
    screen = (
      <div className="app">
        <TopBar
          searchInput={searchInput}
          searchInputRef={searchInputRef}
          onSearchInputChange={handleSearchInputChange}
          onSearchKeyDown={handleSearchKeyDown}
          onClearSearch={handleClearSearch}
          status={status}
          lastSuccessAt={lastSuccessAt}
          failedCount={failedCount}
          syncRunning={syncRunning}
          refreshBusy={refreshBusy}
          onRefresh={() => {
            void handleRefresh();
          }}
          onOpenSettings={() => setDialog({ kind: 'settings' })}
        />
        {banner ? <Banner banner={banner} onAction={handleBannerAction} /> : null}
        <div className="workspace">
          <FolderTree
            library={library}
            selection={effectiveSelection}
            expanded={expanded}
            onSelect={handleSelect}
            onToggle={handleToggleFolder}
          />
          <NoteListPane
            library={library}
            selection={effectiveSelection}
            selectedNoteId={selectedNoteId}
            lastSuccessAt={lastSuccessAt}
            searchActive={searchActive}
            searchResult={searchResult}
            typeFilter={typeFilter}
            onlyCurrentDir={onlyCurrentDirChecked}
            onTypeFilterChange={setTypeFilter}
            onOnlyCurrentDirChange={setOnlyCurrentDir}
            onOpenNote={handleOpenNote}
            onClearSearch={handleClearSearch}
            onRefresh={() => {
              void handleRefresh();
            }}
            refreshBusy={refreshBusy}
            syncRunning={syncRunning}
          />
          <Reader note={selectedNote} lastSuccessAt={lastSuccessAt} />
        </div>
      </div>
    );
  }

  return (
    <>
      {screen}
      {dialog.kind === 'settings' && status && library ? (
        <SettingsDialog
          status={status}
          library={library}
          lastSuccessAt={lastSuccessAt}
          syncRunning={syncRunning}
          resyncBusy={refreshBusy}
          onClose={closeDialog}
          onResync={handleSettingsResync}
          onOpenApiKey={() => setDialog({ kind: 'apiKey', returnTo: 'settings' })}
          onOpenClear={() => setDialog({ kind: 'clear', returnTo: 'settings' })}
        />
      ) : null}
      {dialog.kind === 'apiKey' ? (
        <ApiKeyDialog
          keyConfigured={status?.keyConfigured ?? false}
          onClose={closeDialog}
          onSubmit={handleSaveKey}
        />
      ) : null}
      {dialog.kind === 'clear' && status && library ? (
        <ClearCacheDialog
          sizeBytes={typeof status.snapshot.sizeBytes === 'number' ? status.snapshot.sizeBytes : null}
          syncRunning={status.sync.state === 'running'}
          onClose={closeDialog}
          onConfirm={handleClearCache}
        />
      ) : null}
      <Toast notice={notice} />
    </>
  );
}