import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type DesktopUpdateState = "idle" | "checking" | "available" | "downloading" | "downloaded" | "none" | "error";

export interface DesktopUpdateStatus {
  state: DesktopUpdateState;
  version?: string;
  percent?: number;
  error?: string;
}

/** Exposed by desktop/preload.cjs */
export interface DesktopBridge {
  platform: string;
  version: string;
  checkForUpdates(): Promise<DesktopUpdateStatus>;
  getUpdateStatus(): Promise<DesktopUpdateStatus>;
  installUpdate(): Promise<void>;
  onUpdateStatus(cb: (s: DesktopUpdateStatus) => void): () => void;
  saveFile(name: string, data: string): Promise<boolean>;
  openExternal(url: string): Promise<void>;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}

interface AppNativePlugin {
  print(opts: { name: string }): Promise<void>;
  shareFile(opts: { name: string; data: string; mime: string }): Promise<void>;
  downloadAndInstall(opts: { url: string }): Promise<void>;
  canInstallPackages(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  addListener(event: "downloadProgress", cb: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
}

export const AppNative = registerPlugin<AppNativePlugin>("AppNative");

export function desktop(): DesktopBridge | null {
  return typeof window !== "undefined" && window.desktop ? window.desktop : null;
}

export function isAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export function platformName(): "desktop" | "android" | "web" {
  if (desktop()) return "desktop";
  if (isAndroid()) return "android";
  return "web";
}

/** Print the current page (receipts, mark sheets...). Android WebView needs the native print service. */
export async function printPage(name = "School Manager"): Promise<void> {
  if (isAndroid()) {
    await AppNative.print({ name });
    return;
  }
  window.print();
}

/** Save a text file (backup, CSV). Desktop: save dialog; Android: share sheet; Web: download. */
export async function saveTextFile(name: string, data: string, mime = "application/json"): Promise<boolean> {
  const d = desktop();
  if (d) return d.saveFile(name, data);
  if (isAndroid()) {
    await AppNative.shareFile({ name, data, mime });
    return true;
  }
  const blob = new Blob([data], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export async function openExternal(url: string): Promise<void> {
  const d = desktop();
  if (d) return d.openExternal(url);
  window.open(url, "_blank", "noopener,noreferrer");
}

/** CSV with BOM so Excel shows Bangla correctly. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}
