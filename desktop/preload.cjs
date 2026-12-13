"use strict";
// Exposes a small, typed bridge (window.desktop) — see DesktopBridge in src/client/platform.ts.
const { contextBridge, ipcRenderer } = require("electron");

const versionArg = process.argv.find((a) => a.startsWith("--app-version="));

contextBridge.exposeInMainWorld("desktop", {
  platform: process.platform,
  version: versionArg ? versionArg.slice("--app-version=".length) : "",
  checkForUpdates: () => ipcRenderer.invoke("update:check"),
  getUpdateStatus: () => ipcRenderer.invoke("update:status"),
  installUpdate: () => ipcRenderer.invoke("update:install"),
  onUpdateStatus: (cb) => {
    const listener = (_event, status) => cb(status);
    ipcRenderer.on("update:status", listener);
    return () => ipcRenderer.removeListener("update:status", listener);
  },
  saveFile: (name, data) => ipcRenderer.invoke("file:save", name, data),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
});
