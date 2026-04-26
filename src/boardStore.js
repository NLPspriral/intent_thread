import { reactive, toRaw } from 'vue';
import { DEFAULT_ACCOUNT_SETTINGS, EXAMPLE_DEMANDS, ROOT_ACCOUNT_EMAIL } from './exampleInfo.js';

export const state = reactive({
  demands: [],
  userDemandsByEmail: {},
  userAccountSettingsByEmail: {},
  sourceImport: {
    items: [],
    isUploading: false,
    timerIds: [],
    boundEmail: '',
    runToken: 0,
  },
  account: {
    isLoggedIn: false,
    displayName: '',
    email: '',
    activeSection: 'config',
  },
  selectedId: null,
  currentView: 'list',
  filters: {
    status: 'confirmed',
    priority: 'all',
    sort: 'priority',
    threshold: 0.7,
  },
  pendingExecution: null,
});

function getDemandStore() {
  return globalThis.window?.demandStore ?? null;
}

function clonePlain(value) {
  return structuredClone(toRaw(value));
}

function mergeAccountSettings(settings = {}) {
  return {
    dataSources: {
      ...clonePlain(DEFAULT_ACCOUNT_SETTINGS.dataSources),
      ...(settings.dataSources ?? {}),
    },
    automationPermissions: {
      ...clonePlain(DEFAULT_ACCOUNT_SETTINGS.automationPermissions),
      ...(settings.automationPermissions ?? {}),
    },
  };
}

function hasNonDefaultAccountSettings(settings = {}) {
  const merged = mergeAccountSettings(settings);

  return (
    merged.dataSources.importedPaths.length > 0 ||
    merged.dataSources.uploadedFiles.length > 0 ||
    merged.automationPermissions.mode !== DEFAULT_ACCOUNT_SETTINGS.automationPermissions.mode ||
    merged.automationPermissions.forceExternalConfirm !==
      DEFAULT_ACCOUNT_SETTINGS.automationPermissions.forceExternalConfirm ||
    merged.automationPermissions.allowCalendarAutomation !==
      DEFAULT_ACCOUNT_SETTINGS.automationPermissions.allowCalendarAutomation ||
    merged.automationPermissions.allowBrowserAutomation !==
      DEFAULT_ACCOUNT_SETTINGS.automationPermissions.allowBrowserAutomation
  );
}

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function nowLabel() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

export function getAccountInitials(name, email) {
  const source = (name || email || 'IT').trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'IT';
}

export function createInitialWorkspaceForUser(email) {
  return normalizeEmail(email) === ROOT_ACCOUNT_EMAIL ? clonePlain(EXAMPLE_DEMANDS) : [];
}

export function ensureUserWorkspace(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return [];

  if (!Array.isArray(state.userDemandsByEmail[normalizedEmail])) {
    state.userDemandsByEmail[normalizedEmail] = createInitialWorkspaceForUser(normalizedEmail);
  }

  return state.userDemandsByEmail[normalizedEmail];
}

export function ensureUserAccountSettings(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return mergeAccountSettings();
  }

  if (
    !state.userAccountSettingsByEmail[normalizedEmail] ||
    typeof state.userAccountSettingsByEmail[normalizedEmail] !== 'object'
  ) {
    state.userAccountSettingsByEmail[normalizedEmail] = mergeAccountSettings();
  } else {
    state.userAccountSettingsByEmail[normalizedEmail] = mergeAccountSettings(
      state.userAccountSettingsByEmail[normalizedEmail]
    );
  }

  return state.userAccountSettingsByEmail[normalizedEmail];
}

export function getCurrentUserSettings() {
  if (!state.account.isLoggedIn || !state.account.email) {
    return mergeAccountSettings();
  }

  return ensureUserAccountSettings(state.account.email);
}

export function syncDemandsForCurrentUser() {
  if (!state.account.isLoggedIn || !state.account.email) {
    state.demands = [];
    state.selectedId = null;
    return;
  }

  state.demands = clonePlain(ensureUserWorkspace(state.account.email));
  if (!state.demands.some((item) => item.id === state.selectedId)) {
    state.selectedId = null;
  }
}

export function persistCurrentUserWorkspace() {
  if (!state.account.isLoggedIn || !state.account.email) return;

  state.userDemandsByEmail[normalizeEmail(state.account.email)] = clonePlain(state.demands);
}

export function persistCurrentUserAccountSettings(nextSettings = null) {
  if (!state.account.isLoggedIn || !state.account.email) return mergeAccountSettings(nextSettings ?? {});

  const normalizedEmail = normalizeEmail(state.account.email);
  const currentSettings = ensureUserAccountSettings(state.account.email);
  const mergedSettings = nextSettings
    ? mergeAccountSettings({
        ...currentSettings,
        ...nextSettings,
        dataSources: {
          ...currentSettings.dataSources,
          ...(nextSettings.dataSources ?? {}),
        },
        automationPermissions: {
          ...currentSettings.automationPermissions,
          ...(nextSettings.automationPermissions ?? {}),
        },
      })
    : mergeAccountSettings(currentSettings);

  state.userAccountSettingsByEmail[normalizedEmail] = mergedSettings;
  return mergedSettings;
}

export async function hydrateBoardState() {
  const store = getDemandStore();
  if (!store?.load) return;

  try {
    const result = await store.load();
    if (result?.ok && Array.isArray(result.data)) {
      state.userDemandsByEmail[ROOT_ACCOUNT_EMAIL] = structuredClone(result.data);
    } else if (result?.ok && result.data && typeof result.data === 'object') {
      if (result.data.userDemandsByEmail && typeof result.data.userDemandsByEmail === 'object') {
        state.userDemandsByEmail = structuredClone(result.data.userDemandsByEmail);
      } else if (Array.isArray(result.data.demands)) {
        state.userDemandsByEmail[ROOT_ACCOUNT_EMAIL] = structuredClone(result.data.demands);
      }

      if (result.data.userAccountSettingsByEmail && typeof result.data.userAccountSettingsByEmail === 'object') {
        state.userAccountSettingsByEmail = structuredClone(result.data.userAccountSettingsByEmail);
      }

      if (result.data.account && typeof result.data.account === 'object') {
        const {
          dataSources: legacyDataSources,
          automationPermissions: legacyAutomationPermissions,
          ...restAccount
        } = result.data.account;
        const mergedSettings = mergeAccountSettings({
          dataSources: legacyDataSources,
          automationPermissions: legacyAutomationPermissions,
        });
        state.account = {
          ...state.account,
          ...restAccount,
          isLoggedIn: false,
        };

        const legacySettingsOwner = normalizeEmail(result.data.account.email) || ROOT_ACCOUNT_EMAIL;
        if (
          hasNonDefaultAccountSettings({
            dataSources: legacyDataSources,
            automationPermissions: legacyAutomationPermissions,
          }) &&
          !state.userAccountSettingsByEmail[legacySettingsOwner]
        ) {
          state.userAccountSettingsByEmail[legacySettingsOwner] = mergedSettings;
        }
      }
    } else if (result?.ok === false) {
      console.error('Failed to load encrypted demands:', result.error);
    }
  } catch (error) {
    console.error('Failed to load encrypted demands:', error);
  }

  syncDemandsForCurrentUser();
}

export async function persistBoardState() {
  const store = getDemandStore();
  if (!store?.save) return;

  try {
    persistCurrentUserWorkspace();
    persistCurrentUserAccountSettings();
    const result = await store.save({
      userDemandsByEmail: clonePlain(state.userDemandsByEmail),
      userAccountSettingsByEmail: clonePlain(state.userAccountSettingsByEmail),
      account: {
        ...clonePlain(state.account),
        isLoggedIn: false,
      },
    });
    if (result?.ok === false) {
      console.error('Failed to save encrypted demands:', result.error);
    }
  } catch (error) {
    console.error('Failed to save encrypted demands:', error);
  }
}
