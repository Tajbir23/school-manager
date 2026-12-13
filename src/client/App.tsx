"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import { readSession, writeSession } from "./auth";
import { AppContext } from "./context";
import { getDb } from "./db";
import { useRecord, useSchool } from "./hooks";
import { Shell } from "./layout/Shell";
import { getSyncEngine } from "./sync";
import { Loading, UiProvider } from "./ui";
import Login from "./views/Login";
import Setup from "./views/Setup";

export default function App() {
  const [boot, setBoot] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getDb().open();
        // Ask the browser not to evict our data under storage pressure.
        void navigator.storage?.persist?.().catch(() => undefined);
        if (cancelled) return;
        setBoot("ready");
        void getSyncEngine().start();
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setBoot("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (boot === "error") {
    return (
      <div className="mx-auto mt-20 max-w-lg p-4">
        <div className="card p-6">
          <h1 className="text-lg">লোকাল ডাটাবেস খোলা যায়নি</h1>
          <p className="mt-2 text-sm text-muted">ব্রাউজারের প্রাইভেট মোড বন্ধ করে আবার চেষ্টা করুন, অথবা অ্যাপটি রিস্টার্ট করুন।</p>
          <pre className="mt-3 overflow-auto rounded bg-paper p-2 text-xs">{error}</pre>
          <button className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
            আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }
  if (boot === "loading") return <Loading label="প্রস্তুত হচ্ছে…" />;
  return (
    <UiProvider>
      <Gate />
    </UiProvider>
  );
}

function Gate() {
  const userCount = useLiveQuery(() => getDb().users.filter((u) => !u.deleted).count(), []);
  const school = useSchool();
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => readSession()?.userId ?? null);
  const user = useRecord("users", sessionUserId);

  const logout = useCallback(() => {
    writeSession(null);
    setSessionUserId(null);
  }, []);

  if (userCount === undefined || school === undefined) return <Loading />;
  if (userCount === 0) {
    return (
      <Setup
        onDone={(id) => {
          writeSession(id);
          setSessionUserId(id);
        }}
      />
    );
  }
  if (!sessionUserId || user === null || (user && !user.active)) {
    return <Login school={school} onLogin={(u) => setSessionUserId(u.id)} />;
  }
  if (user === undefined) return <Loading />;
  return (
    <AppContext.Provider value={{ user, school, logout }}>
      <Shell />
    </AppContext.Provider>
  );
}
