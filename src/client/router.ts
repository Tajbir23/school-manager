"use client";

import { useSyncExternalStore } from "react";

export interface Route {
  path: string;
  query: URLSearchParams;
}

function parse(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [p, q = ""] = raw.split("?");
  const path = ("/" + p.replace(/^\/+/, "")).replace(/\/+$/, "") || "/";
  return { path, query: new URLSearchParams(q) };
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

const getHash = () => window.location.hash;
const getServerHash = () => "";

/** Hash routing works the same on the website, inside Electron (app://) and inside Android (Capacitor). */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  return parse(hash);
}

export function href(path: string, query?: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const qs = q.toString();
  return `#${path}${qs ? `?${qs}` : ""}`;
}

export function navigate(path: string, query?: Record<string, string | number | undefined | null>, replace = false) {
  const target = href(path, query);
  if (replace) {
    const url = new URL(window.location.href);
    url.hash = target;
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = target;
  }
}

/** Update query params of the current route without adding a history entry. */
export function setQuery(patch: Record<string, string | number | undefined | null>) {
  const cur = parse(window.location.hash);
  const next: Record<string, string> = {};
  cur.query.forEach((v, k) => (next[k] = v));
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === "") delete next[k];
    else next[k] = String(v);
  }
  navigate(cur.path, next, true);
}
