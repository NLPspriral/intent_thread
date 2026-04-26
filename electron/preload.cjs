const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('demandStore', {
  load: () => ipcRenderer.invoke('demands:load'),
  save: (data) => ipcRenderer.invoke('demands:save', data),
});

contextBridge.exposeInMainWorld('authStore', {
  login: (credentials) => ipcRenderer.invoke('auth:login', credentials),
});

contextBridge.exposeInMainWorld('sourcePicker', {
  pickPaths: () => ipcRenderer.invoke('sources:pick-paths'),
});

window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.dataset.electron = 'true';
});
