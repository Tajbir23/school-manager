"use client";

import { createContext, useContext } from "react";
import type { School, User } from "@/lib/types";

export interface AppContextValue {
  user: User;
  school: School | null;
  logout: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error("AppContext missing");
  return v;
}
