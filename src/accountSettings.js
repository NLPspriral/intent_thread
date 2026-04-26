import { nextTick, reactive } from 'vue';
import {
  getAccountInitials,
  getCurrentUserSettings,
  hydrateBoardState,
  normalizeEmail,
  nowLabel,
  persistBoardState,
  persistCurrentUserAccountSettings,
  persistCurrentUserWorkspace,
  state,
  syncDemandsForCurrentUser,
} from './boardStore.js';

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
  accountForm: {
    displayName: '',
  },
  automationForm: {
    mode: 'confirm_every_time',
    forceExternalConfirm: true,
    allowCalendarAutomation: true,
    allowBrowserAutomation: false,
  },
  sourceImportFeedback: {
    message: '',
    tone: 'error',
  },
});

let initialized = false;

function getAuthStore() {
  return window.authStore ?? null;
}

function getSourcePicker() {
  return window.sourcePicker ?? null;
}

function updateLoginFeedback(message, tone = 'error') {
  accountUiState.loginForm.feedback = message;
  accountUiState.loginForm.feedbackTone = tone;
}

function updateSourceImportFeedback(message, tone = 'error') {
  accountUiState.sourceImportFeedback.message = message;
  accountUiState.sourceImportFeedback.tone = tone;
}

function syncAccountForm() {
  accountUiState.accountForm.displayName = state.account.displayName || '';
}

function syncAutomationForm() {
  const automationPermissions = getCurrentUserSettings().automationPermissions;
  accountUiState.automationForm = {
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

  persistCurrentUserAccountSettings({
    dataSources: {
      importedPaths: state.sourceImport.items.map((item) => item.path),
    },
  });
}

function syncAccountUploadedFiles(records) {
  if (!state.account.isLoggedIn || !state.account.email) return;

  persistCurrentUserAccountSettings({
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
  state.sourceImport.items = [];
  state.sourceImport.isUploading = false;
  state.sourceImport.boundEmail = '';
  state.sourceImport.runToken += 1;
  updateSourceImportFeedback('');
}

function syncSourceImportStateFromAccount(force = false) {
  if (!state.account.isLoggedIn || !state.account.email) {
    clearSourceImportState();
    return;
  }

  const normalizedEmail = normalizeEmail(state.account.email);
  const shouldReplace =
    force ||
    state.sourceImport.boundEmail !== normalizedEmail ||
    (!state.sourceImport.isUploading && state.sourceImport.items.length === 0);

  if (!shouldReplace) return;

  const currentSettings = getCurrentUserSettings();
  clearSourceImportTimers();
  state.sourceImport.items = createSourceImportItems(currentSettings.dataSources.importedPaths);
  state.sourceImport.isUploading = false;
  state.sourceImport.boundEmail = normalizedEmail;
  state.sourceImport.runToken += 1;
  updateSourceImportFeedback('');
}

function getUploadOutcome(path, index) {
  const seed = [...String(path)].reduce((sum, char) => sum + char.charCodeAt(0), index);
  return seed % 5 !== 0;
}

function finalizeSourceUpload() {
  clearSourceImportTimers();
  state.sourceImport.isUploading = false;
  void persistBoardState();
}

function checkSourceUploadCompletion(runToken) {
  if (state.sourceImport.runToken !== runToken) return;

  const completed = state.sourceImport.items.every((item) => item.status === 'success' || item.status === 'failed');
  if (!completed) return;

  const successItems = state.sourceImport.items.filter((item) => item.status === 'success');
  const failedItems = state.sourceImport.items.filter((item) => item.status === 'failed');
  const uploadedFiles = Array.isArray(getCurrentUserSettings().dataSources.uploadedFiles)
    ? getCurrentUserSettings().dataSources.uploadedFiles
    : [];
  const successRecords = successItems.map((item) => ({
    id: `${Date.now()}-${item.id}`,
    name: getSourceFileName(item.path),
    path: item.path,
    uploadedAt: nowLabel(),
  }));

  syncAccountUploadedFiles(uploadedFiles.concat(successRecords));
  state.sourceImport.items = failedItems.map((item) => ({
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

function startUploadForItem(item, index, runToken) {
  const startDelay = index * 220;
  const startTimer = setTimeout(() => {
    if (!state.sourceImport.isUploading || state.sourceImport.runToken !== runToken) return;

    item.status = 'uploading';
    item.statusText = '正在上传...';

    const step = 12 + (index % 3) * 5;
    const intervalId = setInterval(() => {
      if (!state.sourceImport.isUploading || state.sourceImport.runToken !== runToken) {
        clearInterval(intervalId);
        return;
      }

      item.progress = Math.min(100, item.progress + step);
      item.statusText = `已上传 ${item.progress}%`;

      if (item.progress >= 100) {
        clearInterval(intervalId);
        const isSuccess = getUploadOutcome(item.path, index);
        item.status = isSuccess ? 'success' : 'failed';
        item.statusText = isSuccess ? '上传成功，已纳入源数据列表。' : '上传失败，请重新提交该文件。';
        checkSourceUploadCompletion(runToken);
      }
    }, 180);

    state.sourceImport.timerIds.push(intervalId);
  }, startDelay);

  state.sourceImport.timerIds.push(startTimer);
}

export function initAccountSettings(forceImportSync = true) {
  if (forceImportSync || !initialized) {
    syncAccountForm();
    syncAutomationForm();
    syncSourceImportStateFromAccount(forceImportSync);
    accountUiState.loginForm.email = state.account.email ?? '';
    accountUiState.loginForm.password = '';
  }

  initialized = true;
}

export function getCurrentAccountSettings() {
  return getCurrentUserSettings();
}

export function getAccountPanelInitials() {
  return getAccountInitials(state.account.displayName, state.account.email);
}

export function isAutomationDirty() {
  const automationPermissions = getCurrentUserSettings().automationPermissions;
  return (
    accountUiState.automationForm.mode !== automationPermissions.mode ||
    accountUiState.automationForm.forceExternalConfirm !== Boolean(automationPermissions.forceExternalConfirm) ||
    accountUiState.automationForm.allowCalendarAutomation !== Boolean(automationPermissions.allowCalendarAutomation) ||
    accountUiState.automationForm.allowBrowserAutomation !== Boolean(automationPermissions.allowBrowserAutomation)
  );
}

export function openAccountPanel() {
  if (!state.account.isLoggedIn) {
    openLoginModal();
    return;
  }

  initAccountSettings();
  accountUiState.accountPanelOpen = true;
}

export function closeAccountPanel() {
  accountUiState.accountPanelOpen = false;
}

export function openLoginModal() {
  updateLoginFeedback('');
  accountUiState.loginForm.isSubmitting = false;
  accountUiState.loginForm.password = '';
  accountUiState.loginModalOpen = true;
}

export function closeLoginModal() {
  accountUiState.loginModalOpen = false;
  accountUiState.loginForm.isSubmitting = false;
  accountUiState.loginForm.password = '';
  updateLoginFeedback('');
}

export function toggleAccountPanel() {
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
    initAccountSettings(true);
    closeLoginModal();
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

  const displayName = accountUiState.accountForm.displayName.trim();
  if (!displayName) return;

  state.account = {
    ...state.account,
    displayName,
  };
  syncAccountForm();
  await persistBoardState();
}

export function setActiveAccountSection(section) {
  state.account.activeSection = ['config', 'sources', 'automation'].includes(section) ? section : 'config';
  void persistBoardState();
}

export async function saveAutomationSettings() {
  if (!state.account.isLoggedIn) return;
  await nextTick();
  const persistedSettings = persistCurrentUserAccountSettings({
    automationPermissions: {
      ...accountUiState.automationForm,
    },
  });
  await persistBoardState();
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
  state.sourceImport.items = createSourceImportItems(importedPaths);
  syncAccountImportedPaths();
  updateSourceImportFeedback(`已选择 ${importedPaths.length} 个文件，提交后开始上传。`, 'success');
  await persistBoardState();
}

export function removeSourceImportItem(itemId) {
  if (state.sourceImport.isUploading) return;

  state.sourceImport.items = state.sourceImport.items.filter((item) => item.id !== itemId);
  syncAccountImportedPaths();
  void persistBoardState();
}

export function submitSourceUpload() {
  if (!state.account.isLoggedIn) return;

  if (state.sourceImport.isUploading) {
    clearSourceImportTimers();
    state.sourceImport.runToken += 1;
    state.sourceImport.isUploading = false;
    state.sourceImport.items = state.sourceImport.items.map((item) => ({
      ...item,
      progress: 0,
      status: 'idle',
      statusText: '等待上传',
    }));
    syncAccountImportedPaths();
    updateSourceImportFeedback('已取消上传，可重新调整文件列表。');
    return;
  }

  if (!state.sourceImport.items.length) {
    updateSourceImportFeedback('请先选择至少一个文件。');
    return;
  }

  clearSourceImportTimers();
  state.sourceImport.runToken += 1;
  state.sourceImport.isUploading = true;
  state.sourceImport.items = state.sourceImport.items.map((item) => ({
    ...item,
    progress: 0,
    status: 'uploading',
    statusText: '等待上传...',
  }));
  updateSourceImportFeedback('文件上传中，请稍候...', 'success');

  const currentRunToken = state.sourceImport.runToken;
  state.sourceImport.items.forEach((item, index) => {
    startUploadForItem(item, index, currentRunToken);
  });
}

export async function handleLogout() {
  try {
    persistCurrentUserWorkspace();
    persistCurrentUserAccountSettings();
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
  initAccountSettings(true);
}
