import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

export interface NotificationItem {
  id: string;
  title: string;
  message?: string;
  type?: "info" | "success" | "warning" | "error";
  read?: boolean;
  createdAt: number;
}

export interface UIState {
  sidebarOpen: boolean;
  theme: ThemeMode;
  notifications: NotificationItem[];
}

export interface UIActions {
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  addNotification: (n: Omit<NotificationItem, "id" | "createdAt">) => void;
  markNotificationRead: (id: string) => void;
  clearNotifications: () => void;
}

let notifId = 0;
export const useUIStore = create<UIState & UIActions>((set) => ({
  sidebarOpen: true,
  theme: "light",
  notifications: [],
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setTheme: (theme) => set({ theme }),
  addNotification: (n) =>
    set((s) => ({
      notifications: [...s.notifications, { ...n, id: "n-" + ++notifId, createdAt: Date.now(), read: false }],
    })),
  markNotificationRead: (id) =>
    set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
  clearNotifications: () => set({ notifications: [] }),
}));
