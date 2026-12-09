import { create } from "zustand";
import { apiRequest } from "../lib/api";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  status?: string;
  preferences?: {
    defaultProvider?: "gemini" | "openai";
    defaultModel?: string;
    streamResponses?: boolean;
  };
  subscription?: {
    tier: string;
    monthlyTokenLimit: number;
  };
}

interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  initialized: boolean;
  fetchMe: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,
  initialized: false,
  fetchMe: async () => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ user: UserProfile }>("/api/auth/me");
      set({ user: data.user, loading: false, initialized: true });
    } catch {
      set({ user: null, loading: false, initialized: true });
    }
  },
  login: async (email, password) => {
    const data = await apiRequest<{ user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    set({ user: data.user, initialized: true });
  },
  register: async (name, email, password) => {
    const data = await apiRequest<{ user: UserProfile }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password })
    });
    set({ user: data.user, initialized: true });
  },
  logout: async () => {
    await apiRequest("/api/auth/logout", { method: "POST" }).catch(() => null);
    set({ user: null });
  }
}));
