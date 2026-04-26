import { nextTick, reactive } from 'vue';
import {
  getAccountInitials,
  hydrateBoardState,
  normalizeEmail,
  nowLabel,
  persistBoardState,
  persistCurrentUserWorkspace,
  replaceCurrentUserWorkspace,
  state,
  syncDemandsForCurrentUser,
} from './boardStore.js';
import {
  getCurrentUserSettings,
  hydrateUserSettings,
  patchCurrentUserSettings,
  persistUserSettings,
} from './userSettingsStore.js';

export const accountUiState = reactive({
  accountPanelOpen: false,
  loginModalOpen: false,
  loginForm: {
    email: '',
    password: '',
    feedback: '',
    feedbackTone: 'error',
    isSubmitting: false,
  },
  profileDraft: {
    displayName: '',
  },
  automationDraft: {
    mode: 'confirm_every_time',
    forceExternalConfirm: true,
    allowCalendarAutomation: true,
    allowBrowserAutomation: false,
  },
  sourceDraft: {
    items: [],
  },
  sourceImportFeedback: {
    message: '',
    tone: 'error',
  },
  remoteDemandFeedback: {
    message: '',
    tone: 'error',
  },
  isFetchingRemoteDemands: false,
  draftOwnerEmail: '',
});

let initialized = false;
let activeUploadController = null;
let suppressAccountToggleUntil = 0;

function getApiUrl(path) {
  const normalizedPath = String(path).startsWith('/') ? path : `/${path}`;
  const isElectron = globalThis.document?.documentElement?.dataset?.electron === 'true';
  const isFileProtocol = globalThis.location?.protocol === 'file:';

  if (isElectron && isFileProtocol) {
    return `http://127.0.0.1:8000${normalizedPath}`;
  }

  return normalizedPath;
}

function getAuthStore() {
  return window.authStore ?? null;
}

function getSourcePicker() {
  return window.sourcePicker ?? null;
}

function base64ToBlob(base64, type = 'application/octet-stream') {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type });
}

function updateLoginFeedback(message, tone = 'error') {
  accountUiState.loginForm.feedback = message;
  accountUiState.loginForm.feedbackTone = tone;
}

function updateSourceImportFeedback(message, tone = 'error') {
  accountUiState.sourceImportFeedback.message = message;
  accountUiState.sourceImportFeedback.tone = tone;
}

function updateRemoteDemandFeedback(message, tone = 'error') {
  accountUiState.remoteDemandFeedback.message = message;
  accountUiState.remoteDemandFeedback.tone = tone;
}

function getCurrentSettingsSnapshot() {
  return getCurrentUserSettings();
}

function getCurrentProfileSettings() {
  return getCurrentSettingsSnapshot().profile;
}

function getCurrentAutomationPermissions() {
  return getCurrentSettingsSnapshot().automationPermissions;
}

function getCurrentImportedPaths() {
  return getCurrentSettingsSnapshot().dataSources.importedPaths;
}

function getCurrentUploadedFiles() {
  return getCurrentSettingsSnapshot().dataSources.uploadedFiles;
}

function getResolvedDisplayName(fallbackDisplayName = '') {
  const settingsDisplayName = String(getCurrentProfileSettings()?.displayName || '').trim();
  return settingsDisplayName || fallbackDisplayName || state.account.email.split('@')[0] || 'IntentThread 用户';
}

function hydrateProfileDraft() {
  accountUiState.profileDraft.displayName = getResolvedDisplayName(state.account.displayName || '');
}

function hydrateAutomationDraft() {
  const automationPermissions = getCurrentAutomationPermissions();
  accountUiState.automationDraft = {
    mode: automationPermissions.mode,
    forceExternalConfirm: Boolean(automationPermissions.forceExternalConfirm),
    allowCalendarAutomation: Boolean(automationPermissions.allowCalendarAutomation),
    allowBrowserAutomation: Boolean(automationPermissions.allowBrowserAutomation),
  };
}

function createSourceImportItems(paths) {
  return (Array.isArray(paths) ? paths : []).map((path, index) => ({
    id: `${Date.now()}-${index}-${path}`,
    path,
    progress: 0,
    status: 'idle',
    statusText: '等待上传',
  }));
}

function syncAccountImportedPaths() {
  if (!state.account.isLoggedIn || !state.account.email) return;

  patchCurrentUserSettings({
    dataSources: {
      importedPaths: accountUiState.sourceDraft.items.map((item) => item.path),
    },
  });
}

function syncAccountUploadedFiles(records) {
  if (!state.account.isLoggedIn || !state.account.email) return;

  patchCurrentUserSettings({
    dataSources: {
      uploadedFiles: Array.isArray(records) ? records : [],
    },
  });
}

function clearSourceImportTimers() {
  state.sourceImport.timerIds.forEach((timerId) => {
    clearTimeout(timerId);
    clearInterval(timerId);
  });
  state.sourceImport.timerIds = [];
}

function clearSourceImportState() {
  clearSourceImportTimers();
  accountUiState.sourceDraft.items = [];
  state.sourceImport.isUploading = false;
  state.sourceImport.boundEmail = '';
  state.sourceImport.runToken += 1;
  updateSourceImportFeedback('');
}

function resetLoginFormState({ clearEmail = false } = {}) {
  if (clearEmail) {
    accountUiState.loginForm.email = '';
  }
  accountUiState.loginForm.password = '';
  accountUiState.loginForm.isSubmitting = false;
  updateLoginFeedback('');
}

function getDraftOwnerEmail() {
  return normalizeEmail(state.account.email);
}

function hydrateSettingsDraftsFromStore(force = false) {
  if (!state.account.isLoggedIn || !state.account.email) {
    accountUiState.profileDraft.displayName = '';
    hydrateAutomationDraft();
    accountUiState.draftOwnerEmail = '';
    clearSourceImportState();
    return;
  }

  const normalizedEmail = getDraftOwnerEmail();
  if (!force && accountUiState.draftOwnerEmail === normalizedEmail) {
    return;
  }

  hydrateProfileDraft();
  hydrateAutomationDraft();
  syncSourceImportStateFromAccount(true);
  accountUiState.draftOwnerEmail = normalizedEmail;
}

function syncSourceImportStateFromAccount(force = false) {
  if (!state.account.isLoggedIn || !state.account.email) {
    clearSourceImportState();
    return;
  }

  const normalizedEmail = getDraftOwnerEmail();
  const shouldReplace =
    force ||
    state.sourceImport.boundEmail !== normalizedEmail ||
    (!state.sourceImport.isUploading && accountUiState.sourceDraft.items.length === 0);

  if (!shouldReplace) return;

  clearSourceImportTimers();
  accountUiState.sourceDraft.items = createSourceImportItems(getCurrentImportedPaths());
  state.sourceImport.isUploading = false;
  state.sourceImport.boundEmail = normalizedEmail;
  state.sourceImport.runToken += 1;
  updateSourceImportFeedback('');
}

async function uploadRawDataFiles(files, email, signal) {
  const formData = new FormData();
  formData.append('email', email);

  files.forEach((file) => {
    const blob = base64ToBlob(file.contentBase64);
    formData.append('files', blob, file.name);
    formData.append('paths', file.path);
  });

  const response = await fetch(getApiUrl('/api/rawdata'), {
    method: 'POST',
    body: formData,
    signal,
  });

  if (!response.ok) {
    throw new Error(`上传失败（HTTP ${response.status}）`);
  }

  return response.json();
}

function formatRemoteDateTime(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value).replace('T', ' ').slice(0, 16);
  }

  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function mapRemotePriority(priority) {
  if (priority >= 2) return 'high';
  if (priority >= 1) return 'medium';
  return 'low';
}

function mapRemoteDemandSource(snippet, fallbackCapturedAt) {
  return {
    sourceName: snippet?.platform || 'unknown',
    capturedAt: formatRemoteDateTime(snippet?.create_time || snippet?.created_time || fallbackCapturedAt),
    snippet: snippet?.content || '',
  };
}

function mapRemoteDemand(demand, exportTime) {
  const identifiedAt = formatRemoteDateTime(exportTime);
  const createdTime = demand?.created_time || exportTime;

  return {
    id: demand?.id || `remote-${Date.now()}`,
    title: demand?.title || '未命名需求',
    summary: demand?.summary || '暂无摘要',
    status: 'pending',
    priority: mapRemotePriority(Number(demand?.priority ?? 0)),
    confidence: Number(demand?.confidence ?? 0),
    identifiedAt,
    permissionMode: '每次询问我',
    sources: Array.isArray(demand?.source_snippets)
      ? demand.source_snippets.map((snippet) => mapRemoteDemandSource(snippet, createdTime))
      : [],
    solutions: [],
    solutionContent: String(demand?.contents || ''),
    history: [
      {
        time: identifiedAt || nowLabel(),
        text: '已从远端接口同步需求卡片。',
      },
    ],
  };
}

async function fetchRemoteDemandPayload() {
  const response = await fetch(getApiUrl('/api/demand'), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`远端请求失败（HTTP ${response.status}）`);
  }

  return response.json();
}

function finalizeSourceUpload() {
  clearSourceImportTimers();
  state.sourceImport.isUploading = false;
  activeUploadController = null;
  void persistBoardState();
  void persistUserSettings();
}

function checkSourceUploadCompletion(runToken) {
  if (state.sourceImport.runToken !== runToken) return;

  const completed = accountUiState.sourceDraft.items.every((item) => item.status === 'success' || item.status === 'failed');
  if (!completed) return;

  const successItems = accountUiState.sourceDraft.items.filter((item) => item.status === 'success');
  const failedItems = accountUiState.sourceDraft.items.filter((item) => item.status === 'failed');
  accountUiState.sourceDraft.items = failedItems.map((item) => ({
    ...item,
    progress: 0,
    status: 'idle',
    statusText: '上传失败，请重新提交',
  }));
  syncAccountImportedPaths();

  const successCount = successItems.length;
  const failedCount = failedItems.length;
  updateSourceImportFeedback(
    failedCount
      ? `上传完成：${successCount} 个成功，${failedCount} 个失败。`
      : `上传完成：${successCount} 个文件全部上传成功。`,
    failedCount ? 'error' : 'success'
  );
  finalizeSourceUpload();
}

export function initAccountSettings(forceImportSync = true) {
  if (forceImportSync || !initialized || accountUiState.draftOwnerEmail !== getDraftOwnerEmail()) {
    hydrateSettingsDraftsFromStore(true);
    accountUiState.loginForm.email = state.account.email ?? '';
    accountUiState.loginForm.password = '';
  }

  initialized = true;
}

export function getCurrentAccountSettings() {
  return getCurrentSettingsSnapshot();
}

export function getAccountPanelInitials() {
  return getAccountInitials(state.account.displayName, state.account.email);
}

export function isProfileDirty() {
  return accountUiState.profileDraft.displayName.trim() !== getResolvedDisplayName(state.account.displayName || '');
}

export function isAutomationDirty() {
  const automationPermissions = getCurrentAutomationPermissions();
  return (
    accountUiState.automationDraft.mode !== automationPermissions.mode ||
    accountUiState.automationDraft.forceExternalConfirm !== Boolean(automationPermissions.forceExternalConfirm) ||
    accountUiState.automationDraft.allowCalendarAutomation !== Boolean(automationPermissions.allowCalendarAutomation) ||
    accountUiState.automationDraft.allowBrowserAutomation !== Boolean(automationPermissions.allowBrowserAutomation)
  );
}

export function openAccountPanel() {
  if (!state.account.isLoggedIn) {
    openLoginModal();
    return;
  }

  if (!initialized || accountUiState.draftOwnerEmail !== getDraftOwnerEmail()) {
    hydrateSettingsDraftsFromStore(true);
    initialized = true;
  }
  accountUiState.loginModalOpen = false;
  accountUiState.accountPanelOpen = true;
}

export function closeAccountPanel() {
  accountUiState.accountPanelOpen = false;
}

export function openLoginModal() {
  accountUiState.accountPanelOpen = false;
  resetLoginFormState();
  accountUiState.loginModalOpen = true;
}

export function closeLoginModal() {
  accountUiState.loginModalOpen = false;
  resetLoginFormState();
}

export function toggleAccountPanel() {
  if (Date.now() < suppressAccountToggleUntil) {
    return;
  }

  if (!state.account.isLoggedIn) {
    if (accountUiState.loginModalOpen) {
      closeLoginModal();
    } else {
      openLoginModal();
    }
    return;
  }

  if (accountUiState.accountPanelOpen) {
    closeAccountPanel();
    return;
  }

  openAccountPanel();
}

export async function submitLogin() {
  const email = accountUiState.loginForm.email.trim();
  const password = accountUiState.loginForm.password;

  if (!email || !password) {
    updateLoginFeedback('请输入邮箱和密码。');
    return;
  }

  const authStore = getAuthStore();
  if (!authStore?.login) {
    updateLoginFeedback('当前环境不支持安全登录校验。');
    return;
  }

  updateLoginFeedback('');
  accountUiState.loginForm.isSubmitting = true;
  try {
    const result = await authStore.login({ email, password });

    if (!result?.ok || !result.account) {
      updateLoginFeedback(result?.error || '邮箱或密码错误。');
      return;
    }

    state.account = {
      ...state.account,
      isLoggedIn: true,
      displayName: result.account.displayName || email.split('@')[0] || 'IntentThread 用户',
      email: result.account.email || email,
      role: result.account.role || 'user',
      activeSection: 'config',
    };

    syncDemandsForCurrentUser();
    state.account.displayName = getResolvedDisplayName(state.account.displayName);
    suppressAccountToggleUntil = Date.now() + 500;
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    closeAllAccountUi();
    initAccountSettings(true);
    await persistBoardState();
  } catch (error) {
    console.error('Failed to complete login flow:', error);
    updateLoginFeedback('登录过程中出现异常，请稍后重试。');
  } finally {
    accountUiState.loginForm.isSubmitting = false;
  }
}

export async function saveAccountProfile() {
  if (!state.account.isLoggedIn) return;

  const displayName = accountUiState.profileDraft.displayName.trim();
  if (!displayName) return;

  patchCurrentUserSettings({
    profile: {
      displayName,
    },
  });
  state.account = {
    ...state.account,
    displayName,
  };
  hydrateProfileDraft();
  await persistUserSettings();
  await persistBoardState();
}

export function setActiveAccountSection(section) {
  state.account.activeSection = ['config', 'sources', 'automation'].includes(section) ? section : 'config';
  void persistBoardState();
}

export async function saveAutomationSettings() {
  if (!state.account.isLoggedIn) return;
  await nextTick();
  patchCurrentUserSettings({
    automationPermissions: {
      ...accountUiState.automationDraft,
    },
  });
  await persistUserSettings();
}

export async function fetchRemoteDemands() {
  if (!state.account.isLoggedIn || accountUiState.isFetchingRemoteDemands) return;

  accountUiState.isFetchingRemoteDemands = true;
  updateRemoteDemandFeedback('正在从远端获取需求卡片...', 'success');

  try {
    const payload = await fetchRemoteDemandPayload();
    const exportTime = payload?.export_time ?? nowLabel();
    const intents = Array.isArray(payload?.intents) ? payload.intents : [];
    const mappedDemands = intents.map((intent) => mapRemoteDemand(intent, exportTime));

    replaceCurrentUserWorkspace(mappedDemands);
    state.filters.status = 'all';
    state.currentView = 'list';
    persistCurrentUserWorkspace();
    await persistBoardState();

    updateRemoteDemandFeedback(`已从远端同步 ${mappedDemands.length} 张需求卡片。`, 'success');
  } catch (error) {
    console.error('Failed to fetch remote demands:', error);
    updateRemoteDemandFeedback(error instanceof Error ? error.message : '远端获取失败，请稍后重试。');
  } finally {
    accountUiState.isFetchingRemoteDemands = false;
  }
}

export async function pickSourceFiles() {
  if (!state.account.isLoggedIn || state.sourceImport.isUploading) return;

  const sourcePicker = getSourcePicker();
  if (!sourcePicker?.pickPaths) {
    updateSourceImportFeedback('当前环境不支持打开本地文件选择器。');
    return;
  }

  updateSourceImportFeedback('');
  const result = await sourcePicker.pickPaths();

  if (!result?.ok) {
    updateSourceImportFeedback(result?.error || '导入失败，请稍后重试。');
    return;
  }

  if (result.canceled) {
    updateSourceImportFeedback('已取消选择。');
    return;
  }

  const importedPaths = Array.isArray(result.paths) ? result.paths : [];
  accountUiState.sourceDraft.items = createSourceImportItems(importedPaths);
  syncAccountImportedPaths();
  updateSourceImportFeedback(`已选择 ${importedPaths.length} 个文件，提交后开始上传。`, 'success');
  await persistBoardState();
  await persistUserSettings();
}

export function removeSourceImportItem(itemId) {
  if (state.sourceImport.isUploading) return;

  accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.filter((item) => item.id !== itemId);
  syncAccountImportedPaths();
  void persistBoardState();
  void persistUserSettings();
}

export function submitSourceUpload() {
  if (!state.account.isLoggedIn) return;

  if (state.sourceImport.isUploading) {
    activeUploadController?.abort();
    clearSourceImportTimers();
    state.sourceImport.runToken += 1;
    state.sourceImport.isUploading = false;
    accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.map((item) => ({
      ...item,
      progress: 0,
      status: 'idle',
      statusText: '等待上传',
    }));
    syncAccountImportedPaths();
    updateSourceImportFeedback('已取消上传，可重新调整文件列表。');
    void persistUserSettings();
    return;
  }

  if (!accountUiState.sourceDraft.items.length) {
    updateSourceImportFeedback('请先选择至少一个文件。');
    return;
  }

  clearSourceImportTimers();
  state.sourceImport.runToken += 1;
  state.sourceImport.isUploading = true;
  activeUploadController = new AbortController();
  accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.map((item) => ({
    ...item,
    progress: 15,
    status: 'uploading',
    statusText: '准备上传...',
  }));
  updateSourceImportFeedback('文件上传中，请稍候...', 'success');

  const currentRunToken = state.sourceImport.runToken;
  void (async () => {
    try {
      const sourcePicker = getSourcePicker();
      if (!sourcePicker?.readFiles) {
        throw new Error('当前环境不支持读取本地文件内容。');
      }

      const readResult = await sourcePicker.readFiles(accountUiState.sourceDraft.items.map((item) => item.path));
      if (!readResult?.ok) {
        throw new Error(readResult?.error || '读取本地文件失败。');
      }
      if (state.sourceImport.runToken !== currentRunToken) return;

      accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.map((item) => ({
        ...item,
        progress: 55,
        status: 'uploading',
        statusText: '正在上传到服务端...',
      }));

      const payload = await uploadRawDataFiles(
        Array.isArray(readResult.files) ? readResult.files : [],
        state.account.email,
        activeUploadController?.signal
      );
      if (state.sourceImport.runToken !== currentRunToken) return;

      const uploaded = Array.isArray(payload?.uploaded) ? payload.uploaded : [];
      const failed = Array.isArray(payload?.failed) ? payload.failed : [];
      const uploadedByPath = new Map(uploaded.map((record) => [record.path, record]));
      const failedByPath = new Map(failed.map((record) => [record.path, record]));

      accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.map((item) => {
        const successRecord = uploadedByPath.get(item.path);
        const failedRecord = failedByPath.get(item.path);
        if (successRecord) {
          return {
            ...item,
            progress: 100,
            status: 'success',
            statusText: '上传成功，已纳入源数据列表。',
          };
        }

        return {
          ...item,
          progress: 100,
          status: 'failed',
          statusText: failedRecord?.error || '上传失败，请重新提交该文件。',
        };
      });

      const uploadedFiles = Array.isArray(getCurrentUploadedFiles()) ? getCurrentUploadedFiles() : [];
      const successRecords = uploaded.map((record, index) => ({
        id: record.stored_id || `${Date.now()}-${index}-${record.name}`,
        name: record.name,
        path: record.path,
        uploadedAt: formatRemoteDateTime(record.uploaded_at) || nowLabel(),
      }));
      syncAccountUploadedFiles(uploadedFiles.concat(successRecords));
      checkSourceUploadCompletion(currentRunToken);
    } catch (error) {
      if (error?.name === 'AbortError') return;

      console.error('Failed to upload source files:', error);
      if (state.sourceImport.runToken !== currentRunToken) return;
      accountUiState.sourceDraft.items = accountUiState.sourceDraft.items.map((item) => ({
        ...item,
        progress: 0,
        status: 'failed',
        statusText: '上传失败，请重新提交该文件。',
      }));
      updateSourceImportFeedback(error instanceof Error ? error.message : '上传失败，请稍后重试。');
      finalizeSourceUpload();
    }
  })();
}

export async function handleLogout() {
  try {
    persistCurrentUserWorkspace();
    patchCurrentUserSettings();
    state.account = {
      isLoggedIn: false,
      displayName: '',
      email: '',
      role: 'guest',
      activeSection: 'config',
    };
    syncDemandsForCurrentUser();
    clearSourceImportState();
    initAccountSettings();
    closeAccountPanel();
    closeLoginModal();
    await persistBoardState();
    await persistUserSettings();
  } catch (error) {
    console.error('Failed to complete logout flow:', error);
    closeAccountPanel();
    closeLoginModal();
  }
}

export function getSourceFileName(path) {
  return String(path).split(/[\\/]/).filter(Boolean).pop() || path;
}

export function getSourceStatusLabel(status) {
  if (status === 'uploading') return '上传中';
  if (status === 'success') return '上传成功';
  if (status === 'failed') return '上传失败';
  return '待上传';
}

export function closeAllAccountUi() {
  accountUiState.accountPanelOpen = false;
  accountUiState.loginModalOpen = false;
}

export async function initAccountStore() {
  await hydrateBoardState();
  await hydrateUserSettings();
  initAccountSettings(true);
}
