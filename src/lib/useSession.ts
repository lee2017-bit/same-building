"use client";

import { useCallback, useEffect, useState } from "react";
import { backend, backendConfigured } from "./backend";

export type SessionUser = { id: string; email?: string | null; name?: string | null };
export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: SessionUser }
  | { status: "unavailable"; message: string };

const listeners = new Set<() => void>();
/** Tell every mounted useSession() to re-read the session (after sign-in or sign-out). */
export function notifySessionChanged() {
  listeners.forEach((l) => l());
}

export function useSession(): SessionState & { refresh: () => void } {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const refresh = useCallback(() => {
    if (!backendConfigured()) {
      setState({ status: "unavailable", message: "The app isn't connected to its backend." });
      return;
    }
    backend()
      .auth.getSession()
      .then(({ data, error }) => {
        if (error && error.status === 0) {
          setState({ status: "unavailable", message: "We can't reach the server right now." });
          return;
        }
        const user = data?.session?.user;
        setState(user ? { status: "signed-in", user: { id: user.id, email: user.email, name: user.name } } : { status: "signed-out" });
      })
      .catch(() => setState({ status: "unavailable", message: "We can't reach the server right now." }));
  }, []);

  useEffect(() => {
    refresh();
    listeners.add(refresh);
    return () => {
      listeners.delete(refresh);
    };
  }, [refresh]);

  return { ...state, refresh };
}
