import { toRaw } from 'vue';
import { state, normalizeEmail } from './boardStore.js';
import { DEFAULT_ACCOUNT_SETTINGS, ROOT_ACCOUNT_EMAIL } from './exampleInfo.js';

function getSettingsStore() {
  return globalThis.window?.settingsStore ?? null;
}

function getLegacyDemandStore() {
  return globalThis.window?.demandStore ?? null;
}

function clonePlain(value) {
  const rawValue = toRaw(value);

  try {
    return structuredClone(rawValue);
  } catch {
    return JSON.parse(JSON.stringify(rawValue));
  }
}

export function mergeUserSettings(settings = {}) {
  return {
    profile: {
      ...clonePlain(DEFAULT_ACCOUNT_SETTINGS.profile),
      ...(settings.profile ?? {}),
    },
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

function normalizeUserSettingsMap(settingsByEmail = {}) {
  return Object.fromEntries(
    Object.entries(settingsByEmail)
      .map(([email, settings]) => [normalizeEmail(email), mergeUserSettings(settings)])
      .filter(([email]) => Boolean(email))
  );
}

function hasNonDefaultUserSettings(settings = {}) {
  const merged = mergeUserSettings(settings);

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

export function ensureUserSettings(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return mergeUserSettings();
  }

  if (
    !state.userAccountSettingsByEmail[normalizedEmail] ||
    typeof state.userAccountSettingsByEmail[normalizedEmail] !== 'object'
  ) {
    state.userAccountSettingsByEmail[normalizedEmail] = mergeUserSettings();
  } else {
    state.userAccountSettingsByEmail[normalizedEmail] = mergeUserSettings(
      state.userAccountSettingsByEmail[normalizedEmail]
    );
  }

  return state.userAccountSettingsByEmail[normalizedEmail];
}

function readUserSettings(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return mergeUserSettings();
  }

  const existingSettings = state.userAccountSettingsByEmail[normalizedEmail];
  if (!existingSettings || typeof existingSettings !== 'object') {
    return mergeUserSettings();
  }

  return mergeUserSettings(existingSettings);
}

export function getUserSettings(email) {
  return readUserSettings(email);
}

export function getCurrentUserSettings() {
  if (!state.account.isLoggedIn || !state.account.email) {
    return mergeUserSettings();
  }

  return readUserSettings(state.account.email);
}

export function patchCurrentUserSettings(nextSettings = null) {
  if (!state.account.isLoggedIn || !state.account.email) return mergeUserSettings(nextSettings ?? {});

  const normalizedEmail = normalizeEmail(state.account.email);
  const currentSettings = readUserSettings(state.account.email);
  const mergedSettings = nextSettings
    ? mergeUserSettings({
        ...currentSettings,
        ...nextSettings,
        profile: {
          ...currentSettings.profile,
          ...(nextSettings.profile ?? {}),
        },
        dataSources: {
          ...currentSettings.dataSources,
          ...(nextSettings.dataSources ?? {}),
        },
        automationPermissions: {
          ...currentSettings.automationPermissions,
          ...(nextSettings.automationPermissions ?? {}),
        },
      })
    : mergeUserSettings(currentSettings);

  state.userAccountSettingsByEmail[normalizedEmail] = mergedSettings;
  return mergedSettings;
}

async function loadLegacySettingsFromDemandStore() {
  const legacyStore = getLegacyDemandStore();
  if (!legacyStore?.load) return null;

  try {
    const result = await legacyStore.load();
    if (!result?.ok || !result.data || typeof result.data !== 'object') {
      return null;
    }

    const migratedSettings = {};

    if (result.data.userAccountSettingsByEmail && typeof result.data.userAccountSettingsByEmail === 'object') {
      Object.entries(result.data.userAccountSettingsByEmail).forEach(([email, settings]) => {
        const normalizedEmail = normalizeEmail(email);
        if (normalizedEmail) {
          migratedSettings[normalizedEmail] = mergeUserSettings(settings);
        }
      });
    }

    if (result.data.account && typeof result.data.account === 'object') {
      const normalizedEmail = normalizeEmail(result.data.account.email) || ROOT_ACCOUNT_EMAIL;
      const legacySettings = {
        dataSources: result.data.account.dataSources,
        automationPermissions: result.data.account.automationPermissions,
      };

      if (hasNonDefaultUserSettings(legacySettings) && !migratedSettings[normalizedEmail]) {
        migratedSettings[normalizedEmail] = mergeUserSettings(legacySettings);
      }
    }

    return Object.keys(migratedSettings).length ? migratedSettings : null;
  } catch (error) {
    console.error('Failed to load legacy user settings:', error);
    return null;
  }
}

export async function hydrateUserSettings() {
  const store = getSettingsStore();
  let hydratedSettings = null;

  if (store?.load) {
    try {
      const result = await store.load();
      if (result?.ok && result.data && typeof result.data === 'object') {
        hydratedSettings = result.data.userAccountSettingsByEmail ?? result.data;
      } else if (result?.ok === false) {
        console.error('Failed to load encrypted user settings:', result.error);
      }
    } catch (error) {
      console.error('Failed to load encrypted user settings:', error);
    }
  }

  if (!hydratedSettings || typeof hydratedSettings !== 'object' || Object.keys(hydratedSettings).length === 0) {
    hydratedSettings = await loadLegacySettingsFromDemandStore();
    if (hydratedSettings) {
      state.userAccountSettingsByEmail = structuredClone(normalizeUserSettingsMap(hydratedSettings));
      await persistUserSettings();
      return;
    }
  }

  if (hydratedSettings && typeof hydratedSettings === 'object') {
    state.userAccountSettingsByEmail = structuredClone(normalizeUserSettingsMap(hydratedSettings));
  }
}

export async function persistUserSettings() {
  const store = getSettingsStore();
  if (!store?.save) return;

  try {
    const normalizedSettingsMap = normalizeUserSettingsMap(state.userAccountSettingsByEmail);
    if (state.account.isLoggedIn && state.account.email) {
      normalizedSettingsMap[normalizeEmail(state.account.email)] = readUserSettings(state.account.email);
    }

    const result = await store.save({
      userAccountSettingsByEmail: clonePlain(normalizedSettingsMap),
    });

    if (result?.ok === false) {
      console.error('Failed to save encrypted user settings:', result.error);
    }
  } catch (error) {
    console.error('Failed to save encrypted user settings:', error);
  }
}
