import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Code2,
  Cpu,
  FileText,
  FolderGit2,
  FolderOpen,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  MessagesSquare,
  Microscope,
  Search,
  Settings,
  Shield,
  Sparkles,
  X
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { AetherLogo } from "./AetherLogo";
import { Badge, Button } from "../ui/Primitives";

const NAV_GROUPS = [
  {
    label: "OVERVIEW",
    items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard }]
  },
  {
    label: "INTELLIGENCE",
    items: [
      { to: "/chat", label: "AI Chat", icon: MessagesSquare },
      { to: "/research", label: "Research", icon: Microscope },
      { to: "/knowledge", label: "Knowledge", icon: BookOpen }
    ]
  },
  {
    label: "AGENTS",
    items: [
      { to: "/agents", label: "Agent Studio", icon: Bot },
      { to: "/workflows", label: "Workflow Builder", icon: GitBranch },
      { to: "/history", label: "Task History", icon: History }
    ]
  },
  {
    label: "STUDIO",
    items: [
      { to: "/creative", label: "Creative Studio", icon: Sparkles },
      { to: "/coding", label: "Coding Studio", icon: Code2 },
      { to: "/documents", label: "Documents", icon: FileText }
    ]
  },
  {
    label: "MANAGEMENT",
    items: [
      { to: "/projects", label: "Projects", icon: FolderGit2 },
      { to: "/files", label: "Files", icon: FolderOpen },
      { to: "/notifications", label: "Notifications", icon: Bell }
    ]
  },
  {
    label: "SYSTEM",
    items: [
      { to: "/usage", label: "Usage", icon: BarChart3 },
      { to: "/models", label: "Model Gateway", icon: Cpu },
      { to: "/settings", label: "Settings", icon: Settings }
    ]
  }
];

export function AppShell() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const {
    models,
    selectedModel,
    setSelectedModel,
    usage,
    loadGatewayData
  } = useAppStore();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; title: string; type: "conversation" | "project"; to: string }>
  >([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dbNotifications, setDbNotifications] = useState<
    Array<{ id: string; title: string; message: string; read: boolean }>
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);

  async function refreshNotifications() {
    try {
      const res = await apiRequest<{
        notifications: typeof dbNotifications;
        unreadCount: number;
      }>("/api/notifications");
      setDbNotifications(res.notifications.slice(0, 8));
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore if unauthenticated
    }
  }

  useEffect(() => {
    loadGatewayData();
    refreshNotifications();
  }, [loadGatewayData]);

  useEffect(() => {
    if (!searchOpen) return;
    const timer = setTimeout(async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }
      try {
        const [convRes, projRes] = await Promise.all([
          apiRequest<{ conversations: Array<{ id: string; title: string }> }>(
            `/api/conversations?q=${encodeURIComponent(searchQuery)}`
          ),
          apiRequest<{ projects: Array<{ id: string; name: string }> }>(
            `/api/projects?q=${encodeURIComponent(searchQuery)}`
          )
        ]);
        const filteredProjects = projRes.projects.map((p) => ({
          id: p.id,
          title: p.name,
          type: "project" as const,
          to: `/projects?id=${p.id}`
        }));
        const convItems = convRes.conversations.map((c) => ({
          id: c.id,
          title: c.title,
          type: "conversation" as const,
          to: `/chat?id=${c.id}`
        }));
        setSearchResults([...convItems.slice(0, 6), ...filteredProjects.slice(0, 4)]);
      } catch {
        setSearchResults([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  async function handleNewChat() {
    try {
      const res = await apiRequest<{ conversation: { id: string } }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ title: "New Conversation" })
      });
      navigate(`/chat?id=${res.conversation.id}`);
      setMobileNavOpen(false);
    } catch {
      navigate("/chat");
    }
  }

  const usagePct = usage?.monthlyTokenLimit
    ? Math.min(100, Math.round((usage.totalTokens / usage.monthlyTokenLimit) * 100))
    : 0;

  return (
    <div className="flex min-h-screen bg-[#07080d] text-[#f3f4f8]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-white/8 bg-[#0b0d14] transition-transform lg:static lg:flex ${
          mobileNavOpen ? "flex translate-x-0" : "hidden lg:flex"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3.5">
          <Link to="/dashboard">
            <AetherLogo />
          </Link>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden text-zinc-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-3">
          <Button onClick={handleNewChat} className="w-full justify-start">
            <MessageSquarePlus className="h-4 w-4" />
            New Chat
          </Button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileNavOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between rounded-xl px-3 py-1.5 text-sm transition-all ${
                          isActive
                            ? "bg-violet-500/15 text-violet-200 border border-violet-500/30 shadow-[0_0_15px_rgba(139,92,246,0.18)]"
                            : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100 border border-transparent"
                        }`
                      }
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.to === "/notifications" && unreadCount > 0 && (
                        <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                          {unreadCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}

          {user?.role === "ADMIN" && (
            <NavLink
              to="/admin"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all ${
                  isActive
                    ? "bg-cyan-500/15 text-cyan-200 border border-cyan-500/30"
                    : "text-cyan-400/80 hover:bg-cyan-500/10 hover:text-cyan-200 border border-transparent"
                }`
              }
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Admin</span>
            </NavLink>
          )}
        </nav>

        <div className="border-t border-white/8 p-3 text-xs">
          <div className="flex items-center justify-between text-zinc-400">
            <span>Plan: {usage?.tier || user?.subscription?.tier || "FREE"}</span>
            <span>{usagePct}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
              style={{ width: `${usagePct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500">
            {(usage?.totalTokens ?? 0).toLocaleString()} /{" "}
            {(usage?.monthlyTokenLimit ?? 250000).toLocaleString()} tokens
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/8 bg-[#07080d]/90 px-4 py-2.5 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1018] px-3 py-1.5 text-xs text-zinc-400 hover:border-violet-500/40 hover:text-zinc-200 transition-colors w-48 sm:w-64"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="truncate">Search chats & projects...</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              aria-label="Global Model Selector"
              value={selectedModel}
              onChange={(e) => {
                const chosen = models.find((m) => m.id === e.target.value);
                if (chosen) setSelectedModel(chosen.provider, chosen.id);
              }}
              className="rounded-xl border border-white/10 bg-[#0e1018] px-3 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
            >
              {(models.length > 0
                ? models
                : [
                    { id: "gemini-3.5-flash-lite", displayName: "Gemini 2.5 Flash", provider: "gemini", configured: false },
                    { id: "gpt-4o-mini", displayName: "GPT-4o mini", provider: "openai", configured: false }
                  ]
              ).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} ({m.configured ? "Ready" : "Key needed"})
                </option>
              ))}
            </select>

            <Link to="/usage" className="hidden md:block">
              <Badge tone="cyan">${(usage?.estimatedCostUsd ?? 0).toFixed(4)}</Badge>
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  refreshNotifications();
                }}
                className="relative rounded-xl border border-white/10 bg-[#0e1018] p-2 text-zinc-300 hover:border-violet-500/40 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-white/10 bg-[#121520] p-3 shadow-2xl z-50">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-200">
                    <span>Notifications ({unreadCount} unread)</span>
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-violet-400 hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {dbNotifications.length === 0 ? (
                      <div className="py-4 text-center text-xs text-zinc-500">All caught up.</div>
                    ) : (
                      dbNotifications.map((n) => (
                        <div key={n.id} className="rounded-xl bg-white/5 p-2.5 text-xs">
                          <div className="font-medium text-zinc-100">{n.title}</div>
                          <div className="mt-0.5 text-zinc-400">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1018] px-2.5 py-1">
              <Link to="/settings" className="flex items-center gap-2 text-xs hover:text-violet-300">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600/30 text-[11px] font-bold text-violet-200">
                  {user?.name?.charAt(0).toUpperCase() || "A"}
                </div>
                <span className="hidden sm:inline max-w-[100px] truncate">{user?.name}</span>
              </Link>
              <button
                onClick={() => logout().then(() => navigate("/login"))}
                title="Sign out"
                className="text-zinc-400 hover:text-rose-400 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 px-4 backdrop-blur-sm"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#10131e] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <Search className="h-4 w-4 text-violet-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations or projects..."
                className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
              {searchResults.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">
                  {searchQuery ? "No matching workspaces found." : "Type to search across chats and projects."}
                </div>
              ) : (
                searchResults.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    onClick={() => {
                      navigate(item.to);
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-white/5"
                  >
                    <span className="truncate text-zinc-200">{item.title}</span>
                    <Badge tone={item.type === "project" ? "cyan" : "violet"}>
                      {item.type}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
