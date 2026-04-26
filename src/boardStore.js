import { reactive, toRaw } from 'vue';
import { ROOT_ACCOUNT_EMAIL } from './exampleInfo.js';

export const state = reactive({
  demands: [],
  userDemandsByEmail: {},
  userAccountSettingsByEmail: {},
  sourceImport: {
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
  return normalizeEmail(email) === ROOT_ACCOUNT_EMAIL ? [] : [];
}

export function replaceCurrentUserWorkspace(demands) {
  if (!state.account.isLoggedIn || !state.account.email) return;

  const normalizedEmail = normalizeEmail(state.account.email);
  const nextDemands = Array.isArray(demands) ? clonePlain(demands) : [];
  state.userDemandsByEmail[normalizedEmail] = nextDemands;
  state.demands = clonePlain(nextDemands);
  state.selectedId = state.demands[0]?.id ?? null;
}

export function ensureUserWorkspace(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return [];

  if (!Array.isArray(state.userDemandsByEmail[normalizedEmail])) {
    state.userDemandsByEmail[normalizedEmail] = createInitialWorkspaceForUser(normalizedEmail);
  }

  return state.userDemandsByEmail[normalizedEmail];
}

function readUserWorkspace(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return [];

  const existingWorkspace = state.userDemandsByEmail[normalizedEmail];
  return Array.isArray(existingWorkspace) ? existingWorkspace : createInitialWorkspaceForUser(normalizedEmail);
}

export function syncDemandsForCurrentUser() {
  if (!state.account.isLoggedIn || !state.account.email) {
    state.demands = [];
    state.selectedId = null;
    return;
  }

  state.demands = clonePlain(readUserWorkspace(state.account.email));
  if (!state.demands.some((item) => item.id === state.selectedId)) {
    state.selectedId = null;
  }
}

export function persistCurrentUserWorkspace() {
  if (!state.account.isLoggedIn || !state.account.email) return;

  state.userDemandsByEmail[normalizeEmail(state.account.email)] = clonePlain(state.demands);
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

      if (result.data.account && typeof result.data.account === 'object') {
        const { dataSources, automationPermissions, ...restAccount } = result.data.account;
        state.account = {
          ...state.account,
          ...restAccount,
          isLoggedIn: false,
        };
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
    const result = await store.save({
      userDemandsByEmail: clonePlain(state.userDemandsByEmail),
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
