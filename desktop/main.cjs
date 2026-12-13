"use strict";
// Desktop shell (Electron). Serves the static app from app://school/ so IndexedDB, fetch and
// service-free offline use work exactly like the website, and keeps itself updated from GitHub Releases.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const SCHEME = "app";
const HOST = "school";
const START_URL = `${SCHEME}://${HOST}/`;
const WEB_ROOT = path.join(__dirname, "web");
const UPDATE_CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};

// Must run before "ready": a standard + secure scheme gets its own origin with IndexedDB/localStorage.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(start);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

/* ------------------------------ Static file server ------------------------------ */

async function isFile(p) {
  try {
    return (await fs.promises.stat(p)).isFile();
  } catch {
    return false;
  }
}

async function serve(request) {
  try {
    const url = new URL(request.url);
    if (url.host !== HOST) return new Response("Not found", { status: 404 });
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.normalize(path.join(WEB_ROOT, rel));
    if (!file.startsWith(WEB_ROOT + path.sep)) return new Response("Forbidden", { status: 403 });
    let target = file;
    if (!(await isFile(target))) {
      const hasExt = path.extname(target) !== "";
      if (!hasExt && (await isFile(`${target}.html`))) target = `${target}.html`;
      else if (!hasExt) target = path.join(WEB_ROOT, "index.html"); // single-page app fallback
      else return new Response("Not found", { status: 404 });
    }
    const body = await fs.promises.readFile(target);
    const type = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
    return new Response(body, { headers: { "content-type": type, "cache-control": "no-cache" } });
  } catch {
    return new Response("Server error", { status: 500 });
  }
}

/* ------------------------------ Window ------------------------------ */

function isSafeExternal(url) {
  try {
    return ["https:", "http:", "mailto:", "tel:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 480,
    show: false,
    backgroundColor: "#f7f6f0",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      additionalArguments: [`--app-version=${app.getVersion()}`],
    },
  });
  win.once("ready-to-show", () => {
    win.maximize();
    win.show();
  });

  // Links to websites open in the user's browser; the window itself never leaves the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(START_URL)) {
      event.preventDefault();
      if (isSafeExternal(url)) void shell.openExternal(url);
    }
  });

  // Keyboard: zoom (Ctrl +/-/0) and reload (F5) without a visible menu bar.
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const mod = input.control || input.meta;
    const wc = win.webContents;
    if (mod && (input.key === "=" || input.key === "+")) wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 4));
    else if (mod && input.key === "-") wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -3));
    else if (mod && input.key === "0") wc.setZoomLevel(0);
    else if (input.key === "F5") wc.reload();
    else if (input.key === "F12" && !app.isPackaged) wc.toggleDevTools();
    else return;
    event.preventDefault();
  });

  void win.loadURL(START_URL);
  return win;
}

function setupMenu() {
  if (process.platform === "darwin") {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: "appMenu" },
        { role: "editMenu" },
        { label: "View", submenu: [{ role: "reload" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
        { role: "windowMenu" },
      ]),
    );
  } else {
    Menu.setApplicationMenu(null);
  }
}

/* ------------------------------ Auto update ------------------------------ */

let updater = null;
let updateStatus = { state: "idle" };

function setUpdateStatus(status) {
  updateStatus = status;
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("update:status", status);
}

function isNetworkError(err) {
  const text = String((err && (err.code || err.message)) || err);
  return /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|net::/i.test(text);
}

// No release published yet (or the repository is not public): nothing to update to.
function isNoReleaseError(err) {
  return /\b404\b|No published versions|Unable to find latest version|Cannot find latest/i.test(String((err && err.message) || err));
}

function shortError(err) {
  return String((err && err.message) || err).split("\n")[0].slice(0, 200);
}

function setupUpdater() {
  if (!app.isPackaged) return null;
  // Present only when the build was configured with a GitHub repository.
  if (!fs.existsSync(path.join(process.resourcesPath, "app-update.yml"))) return null;
  // On Linux only the AppImage can replace itself; .deb users update from the download page.
  if (process.platform === "linux" && !process.env.APPIMAGE) return null;
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;
  autoUpdater.on("checking-for-update", () => setUpdateStatus({ state: "checking" }));
  autoUpdater.on("update-available", (info) => setUpdateStatus({ state: "available", version: info.version }));
  autoUpdater.on("update-not-available", () => setUpdateStatus({ state: "none" }));
  autoUpdater.on("download-progress", (p) => setUpdateStatus({ state: "downloading", version: updateStatus.version, percent: p.percent }));
  autoUpdater.on("update-downloaded", (info) => setUpdateStatus({ state: "downloaded", version: info.version }));
  autoUpdater.on("error", (err) => {
    // Being offline is normal for this app: stay quiet and try again later.
    if (isNetworkError(err)) setUpdateStatus({ state: "idle" });
    else if (isNoReleaseError(err)) setUpdateStatus({ state: "none" });
    else setUpdateStatus({ state: "error", error: shortError(err) });
  });
  return autoUpdater;
}

async function checkForUpdates() {
  if (!updater) return { state: "none" };
  if (updateStatus.state === "downloaded" || updateStatus.state === "downloading") return updateStatus;
  try {
    await updater.checkForUpdates();
  } catch (err) {
    if (isNoReleaseError(err)) return { state: "none" };
    return { state: "error", error: isNetworkError(err) ? "ইন্টারনেট সংযোগ নেই" : shortError(err) };
  }
  return updateStatus;
}

/* ------------------------------ IPC ------------------------------ */

function registerIpc() {
  ipcMain.handle("update:status", () => updateStatus);
  ipcMain.handle("update:check", () => checkForUpdates());
  ipcMain.handle("update:install", () => {
    if (updater && updateStatus.state === "downloaded") setImmediate(() => updater.quitAndInstall(true, true));
  });
  ipcMain.handle("file:save", async (event, name, data) => {
    if (typeof name !== "string" || typeof data !== "string") return false;
    const safeName = path.basename(name).replace(/[<>:"/\\|?*]/g, "_") || "file.txt";
    const ext = path.extname(safeName).slice(1);
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath("documents"), safeName),
      filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [],
    });
    if (result.canceled || !result.filePath) return false;
    await fs.promises.writeFile(result.filePath, data, "utf8");
    return true;
  });
  ipcMain.handle("open-external", async (_event, url) => {
    if (typeof url === "string" && isSafeExternal(url)) await shell.openExternal(url);
  });
}

/* ------------------------------ Start ------------------------------ */

function start() {
  protocol.handle(SCHEME, serve);
  setupMenu();
  registerIpc();
  updater = setupUpdater();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  if (updater) {
    setTimeout(() => void checkForUpdates(), 10_000);
    setInterval(() => void checkForUpdates(), UPDATE_CHECK_EVERY_MS);
  }
}
