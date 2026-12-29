import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { UserProfile } from "@shared/types";
import { api } from "@/lib/api";
import { auth } from "@/lib/firebase";

export interface ToastItem {
  id: string;
  tone: "success" | "error" | "info";
  message: string;
}

interface AppContextValue {
  user: UserProfile | null;
  loading: boolean;
  unreadMessages: number;
  darkMode: boolean;
  privacyMode: boolean;
  dataVersion: number;
  refreshSession: () => Promise<void>;
  refreshData: () => void;
  setUnreadMessages: (count: number) => void;
  setAuthenticatedUser: (user: UserProfile) => void;
  toggleDarkMode: () => void;
  togglePrivacyMode: () => void;
  logout: () => Promise<void>;
  toast: (message: string, tone?: ToastItem["tone"]) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem("dkb_dark_mode") === "true";
    } catch {
      return false;
    }
  });
  const [privacyMode, setPrivacyMode] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("dkb_dark_mode", String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const toast = useCallback((message: string, tone: ToastItem["tone"] = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!auth.currentUser) {
      setUser(null);
      setUnreadMessages(0);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      setUser(me.user);
      setUnreadMessages(me.unreadMessages);
      setPrivacyMode(me.user.preferences.privacyMode);
      setDarkMode(me.user.preferences.darkMode);
    } catch (err) {
      console.error("Failed to load user profile:", err);
      toast("Profil konnte nicht aus Firestore geladen werden.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setUnreadMessages(0);
        setLoading(false);
        return;
      }
      setLoading(true);
      void refreshSession();
    });
    return () => unsubscribe();
  }, [refreshSession]);

  const refreshData = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const setAuthenticatedUser = useCallback((u: UserProfile) => {
    setUser(u);
    setPrivacyMode(u.preferences.privacyMode);
    setDarkMode(u.preferences.darkMode);
    setDataVersion((v) => v + 1);
    void api.messages().then((m) => setUnreadMessages(m.unreadCount)).catch(() => {});
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (user && auth.currentUser) {
        void api.updateProfile({ preferences: { darkMode: next } }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      if (user && auth.currentUser) {
        void api.updateProfile({ preferences: { privacyMode: next } }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    setUnreadMessages(0);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        unreadMessages,
        darkMode,
        privacyMode,
        dataVersion,
        refreshSession,
        refreshData,
        setUnreadMessages,
        setAuthenticatedUser,
        toggleDarkMode,
        togglePrivacyMode,
        logout,
        toast,
      }}
    >
      {children}
      {/* Toast stack */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex flex-col gap-2 sm:bottom-5"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto animate-fade-in rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md ${
              t.tone === "error"
                ? "border-red-300 bg-red-600 text-white"
                : t.tone === "info"
                  ? "border-sky-300 bg-dkb-navy text-white"
                  : "border-emerald-300 bg-emerald-600 text-white"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
