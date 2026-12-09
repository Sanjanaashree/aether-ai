import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AdminPage } from "./pages/admin/AdminPages";
import { AgentsPage } from "./pages/app/AgentsPage";
import { ChatPage } from "./pages/app/ChatPage";
import { CodingPage } from "./pages/app/CodingPage";
import { CreativePage } from "./pages/app/CreativePage";
import { DashboardPage } from "./pages/app/DashboardPage";
import { FilesPage } from "./pages/app/FilesPage";
import { HistoryPage } from "./pages/app/HistoryPage";
import { ModelsPage } from "./pages/app/ModelsPage";
import { ProjectsPage } from "./pages/app/ProjectsPage";
import { ResearchPage } from "./pages/app/ResearchPage";
import { SettingsPage } from "./pages/app/SettingsPage";
import { AboutPage } from "./pages/public/AboutPage";
import { FeaturesPage } from "./pages/public/FeaturesPage";
import { LandingPage } from "./pages/public/LandingPage";
import { LoginPage } from "./pages/public/LoginPage";
import { PricingPage } from "./pages/public/PricingPage";
import { RegisterPage } from "./pages/public/RegisterPage";
import { useAuthStore } from "./store/useAuthStore";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07080d] text-xs text-zinc-400">
        Initializing AETHER AI Workspace...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "ADMIN") return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Authenticated Application */}
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/research" element={<ResearchPage />} />
          <Route path="/creative" element={<CreativePage />} />
          <Route path="/coding" element={<CodingPage />} />
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/models" element={<ModelsPage />} />
          <Route path="/settings" element={<SettingsPage />} />

          {/* Admin Routes */}
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPage tab="overview" />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/users"
            element={
              <RequireAdmin>
                <AdminPage tab="users" />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/usage"
            element={
              <RequireAdmin>
                <AdminPage tab="usage" />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/models"
            element={
              <RequireAdmin>
                <AdminPage tab="models" />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/logs"
            element={
              <RequireAdmin>
                <AdminPage tab="logs" />
              </RequireAdmin>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
