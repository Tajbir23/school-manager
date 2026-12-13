"use client";

import dynamic from "next/dynamic";
import { Loading } from "./ui";

/** The school app runs entirely in the browser (IndexedDB), so it is never server-rendered. */
const App = dynamic(() => import("./App"), { ssr: false, loading: () => <Loading label="প্রস্তুত হচ্ছে…" /> });

export default function AppRoot() {
  return <App />;
}
