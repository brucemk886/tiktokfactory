const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  saveClip: (buffer, name) => ipcRenderer.invoke("save-clip", buffer, name),
  openClips: () => ipcRenderer.invoke("open-clips"),
});
