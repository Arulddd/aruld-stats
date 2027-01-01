const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('aruldApp', { version: () => ipcRenderer.invoke('version'), check: () => ipcRenderer.invoke('check'), update: () => ipcRenderer.invoke('update'), folder: from => ipcRenderer.invoke('folder', from) })
