import { create } from "zustand";
import { persist } from "zustand/middleware";
import { apiUrl } from "./apiConfig";

type Recruiter = {
  id: string;
  email: string;
  fullName: string;
  company?: string | null;
  avatarUrl?: string | null;
  jobTitle?: string | null;
  phone?: string | null;
  department?: string | null;
  location?: string | null;
  intro?: string | null;
  linkedin?: string | null;
  coverUrl?: string | null;
  isDemo?: boolean;
};

type AuthState = {
  accessToken: string | null;
  user: Recruiter | null;
  initialized: boolean;
  setSession: (accessToken: string, user: Recruiter) => void;
  setUser: (user: Recruiter | null) => void;
  initialize: () => Promise<void>;
  login: (
    email: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<void>;
  register: (
    fullName: string,
    email: string,
    password: string,
    company?: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
};

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    const error = data.error as
      { message?: string; details?: unknown } | undefined;
    if (Array.isArray(error?.details)) {
      const fieldErrors = error.details
        .filter((detail): detail is { path: string; message: string } =>
          Boolean(
            detail &&
            typeof detail === "object" &&
            "path" in detail &&
            "message" in detail,
          ),
        )
        .map(
          (detail) =>
            `${detail.path ? `${detail.path}: ` : ""}${detail.message}`,
        );
      if (fieldErrors.length) throw new Error(fieldErrors.join(" "));
    }
    throw new Error(error?.message ?? "The request could not be completed.");
  }
  return data;
}

let authInitializationPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      user: null,
      initialized: false,
      setSession: (accessToken, user) =>
        set({ accessToken, user, initialized: true }),
      setUser: (user) => set({ user }),
      initialize: async () => {
        if (get().initialized) return;
        if (authInitializationPromise) return authInitializationPromise;
        authInitializationPromise = (async () => {
          let token = get().accessToken;
          try {
            if (!token) {
              const refresh = await fetch(apiUrl("/api/v1/auth/refresh"), {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: "{}",
              });
              if (refresh.ok) {
                const payload = await readJson(refresh);
                token =
                  typeof payload.accessToken === "string"
                    ? payload.accessToken
                    : null;
                const user = payload.recruiter as Recruiter | undefined;
                if (token && user) set({ accessToken: token, user });
              }
            }
            if (token) {
              const response = await fetch(apiUrl("/api/v1/auth/me"), {
                headers: { Authorization: `Bearer ${token}` },
                credentials: "include",
              });
              if (response.ok) {
                const payload = await readJson(response);
                set({
                  accessToken: token,
                  user: payload.recruiter as Recruiter,
                  initialized: true,
                });
                return;
              }
              const refresh = await fetch(apiUrl("/api/v1/auth/refresh"), {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: "{}",
              });
              if (refresh.ok) {
                const refreshed = await readJson(refresh);
                const nextToken =
                  typeof refreshed.accessToken === "string"
                    ? refreshed.accessToken
                    : null;
                const user = refreshed.recruiter as Recruiter | undefined;
                if (nextToken && user) {
                  set({ accessToken: nextToken, user, initialized: true });
                  return;
                }
              }
            }
          } catch {
            set({ accessToken: null, user: null, initialized: true });
            return;
          }
          set({ accessToken: null, user: null, initialized: true });
        })();
        try {
          await authInitializationPromise;
        } finally {
          authInitializationPromise = null;
        }
      },
      login: async (email, password, rememberMe = false) => {
        const response = await fetch(apiUrl("/api/v1/auth/login"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, rememberMe }),
        });
        const payload = await readJson(response);
        if (typeof payload.accessToken !== "string" || !payload.recruiter)
          throw new Error("The server returned an invalid login response.");
        set({
          accessToken: payload.accessToken,
          user: payload.recruiter as Recruiter,
          initialized: true,
        });
      },
      register: async (fullName, email, password, company) => {
        const response = await fetch(apiUrl("/api/v1/auth/register"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName, email, password, company }),
        });
        const payload = await readJson(response);
        if (typeof payload.accessToken !== "string" || !payload.recruiter)
          throw new Error(
            "The server returned an invalid registration response.",
          );
        set({
          accessToken: payload.accessToken,
          user: payload.recruiter as Recruiter,
          initialized: true,
        });
      },
      logout: async () => {
        try {
          await fetch(apiUrl("/api/v1/auth/logout"), {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          });
        } finally {
          set({ accessToken: null, user: null, initialized: true });
        }
      },
    }),
    {
      name: "otech_tokens",
      version: 3,
      migrate: (persistedState: unknown) => {
        const previous = persistedState as { user?: Recruiter | null };
        return {
          accessToken: null,
          user: previous.user ?? null,
          initialized: false,
        };
      },
      partialize: (state) => ({ user: state.user, initialized: false }),
    },
  ),
);
