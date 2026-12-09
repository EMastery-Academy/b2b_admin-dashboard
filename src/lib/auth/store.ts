import { create } from "zustand";

import { ApiError, setUnauthorizedHandler } from "@/lib/api/client";
import * as backend from "@/lib/backend";
import { can, type Capability } from "@/lib/backend/capabilities";
import type { AdminProfile, BackendKind } from "@/lib/backend";

export type AuthStatus = "idle" | "loading" | "authenticated" | "unauthenticated";

type AuthState = {
  status: AuthStatus;
  admin: AdminProfile | null;
  kind: BackendKind;
  bootstrap: () => Promise<AdminProfile | null>;
  login: (email: string, password: string) => Promise<AdminProfile>;
  logout: () => Promise<void>;
  refresh: () => Promise<AdminProfile | null>;
};

type Message = "signed-in" | "signed-out";

const channel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("mastery-b2b-admin-auth") : null;

let bootstrapping: Promise<AdminProfile | null> | null = null;
let refreshing: Promise<AdminProfile | null> | null = null;

/**
 * Who is signed in, for the UI: profile and scopes only. The session itself lives in httpOnly
 * cookies on this origin (set by the backend in prod mode, by the /api door in b2b mode).
 */
export const useAuth = create<AuthState>((set, get) => ({
  status: "idle",
  admin: null,
  kind: "prod",

  bootstrap: () => {
    bootstrapping ??= (async () => {
      if (get().status !== "authenticated") set({ status: "loading" });
      try {
        set({ kind: await backend.loadBackendKind() });
        const admin = await backend.me();
        set({ status: "authenticated", admin });
        return admin;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          const refreshed = await get().refresh();
          if (refreshed) return refreshed;
        }
        set({ status: "unauthenticated", admin: null });
        return null;
      } finally {
        bootstrapping = null;
      }
    })();
    return bootstrapping;
  },

  refresh: () => {
    refreshing ??= (async () => {
      try {
        await backend.refresh();
        const admin = await backend.me();
        set({ status: "authenticated", admin });
        return admin;
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          set({ status: "unauthenticated", admin: null });
          channel?.postMessage("signed-out" satisfies Message);
          return null;
        }
        throw error;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  },

  login: async (email, password) => {
    set({ kind: await backend.loadBackendKind() });
    const admin = await backend.login(email, password);
    set({ status: "authenticated", admin });
    channel?.postMessage("signed-in" satisfies Message);
    return admin;
  },

  logout: async () => {
    try {
      await backend.logout();
    } finally {
      set({ status: "unauthenticated", admin: null });
      channel?.postMessage("signed-out" satisfies Message);
    }
  },
}));

channel?.addEventListener("message", (event: MessageEvent<Message>) => {
  if (event.data === "signed-out") useAuth.setState({ status: "unauthenticated", admin: null });
  else useAuth.getState().bootstrap().catch(() => undefined);
});

// A data request that 401s mid-session refreshes once and retries.
setUnauthorizedHandler(async () => {
  try {
    return Boolean(await useAuth.getState().refresh());
  } catch {
    return false;
  }
});

export function useCan(capability: Capability): boolean {
  return useAuth((state) => can(state.kind, state.admin?.scopes, capability));
}

export function canNow(capability: Capability): boolean {
  const { kind, admin } = useAuth.getState();
  return can(kind, admin?.scopes, capability);
}
