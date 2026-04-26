export const EXAMPLE_ACCOUNTS = [
  {
    email: 'root@example',
    displayName: 'IntentThread Root',
    role: 'root',
  },
];

export const ROOT_ACCOUNT_EMAIL = EXAMPLE_ACCOUNTS[0].email;

export const DEFAULT_ACCOUNT_SETTINGS = {
  profile: {
    displayName: '',
  },
  dataSources: {
    importedPaths: [],
    uploadedFiles: [],
  },
  automationPermissions: {
    mode: 'confirm_every_time',
    forceExternalConfirm: true,
    allowCalendarAutomation: true,
    allowBrowserAutomation: false,
  },
};
