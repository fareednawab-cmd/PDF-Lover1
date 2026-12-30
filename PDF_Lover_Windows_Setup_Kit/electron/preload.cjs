const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pdfLoverDesktop', {
  isDesktop: true,
  platform: process.platform,
  getPendingFile: () => ipcRenderer.invoke('pdf-lover:get-pending-file'),
  readLocalFile: (filePath) => ipcRenderer.invoke('pdf-lover:read-local-file', filePath),
  openPdfDialog: () => ipcRenderer.invoke('pdf-lover:open-pdf-dialog'),
  onOpenFile: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, filePath) => callback(filePath);
    ipcRenderer.on('pdf-lover:open-file', handler);
    return () => ipcRenderer.removeListener('pdf-lover:open-file', handler);
  },
});
