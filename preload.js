'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openDialog: () => ipcRenderer.invoke('dialog:open'),
  readFile: filePath => ipcRenderer.invoke('file:read', filePath),
  save: opts => ipcRenderer.invoke('file:save', opts),
  exportFile: opts => ipcRenderer.invoke('file:export', opts),
  readIcon: rel => ipcRenderer.invoke('icon:read', rel),
  importIcons: () => ipcRenderer.invoke('icon:import'),
  initialFile:() => ipcRenderer.invoke('app:initial-file'),
  setDirty: value => ipcRenderer.send('app:dirty', value),
  closeApp: () => ipcRenderer.send('app:close'),
  pathForFile: file => { try { return webUtils.getPathForFile(file) || null; } catch { return null; } },
  onMenu: cb => ipcRenderer.on('menu', (_e, action) => cb(action)),
});
