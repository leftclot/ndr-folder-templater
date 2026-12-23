const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  binName: process.platform === 'darwin' ? 'Trash' : 'Recycle Bin',
  load: () => ipcRenderer.sendSync('load'),
  save: (state) => ipcRenderer.invoke('save', state),
  chooseLocation: (current) => ipcRenderer.invoke('choose-location', current),
  create: (job) => ipcRenderer.invoke('create', job),
  openCreated: () => ipcRenderer.invoke('open-created'),
});
