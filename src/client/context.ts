"use client";

import { createContext, useContext } from "react";
import type { Permission, RoleDef } from "@/lib/permissions";
import type { School, User } from "@/lib/types";

export interface AppContextValue {
  user: User;
  school: School | null;
  logout: () => void;
  /** Every role (built-in, default and custom). */
  roles: RoleDef[];
  /** Name of the signed-in user's role. */
  roleName: string;
  isAdmin: boolean;
  /** True when the signed-in user's role has the permission (or, for a list, any of them). */
  can: (need: Permission | readonly Permission[]) => boolean;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error("AppContext missing");
  return v;
}
