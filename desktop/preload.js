const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('aruldApp', { version: () => ipcRenderer.invoke('version'), check: () => ipcRenderer.invoke('check'), update: () => ipcRenderer.invoke('update'), updateFromZip: () => ipcRenderer.invoke('update-from-zip') })
