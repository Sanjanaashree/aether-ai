import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AdminPage } from "./pages/admin/AdminPages";
import { AgentsPage } from "./pages/app/AgentsPage";
import { ChatPage } from "./pages/app/ChatPage";
import { CodingPage } from "./pages/app/CodingPage";
import { CreativePage } from "./pages/app/CreativePage";
import { DashboardPage } from "./pages/app/DashboardPage";
import { DocumentsPage } from "./pages/app/DocumentsPage";
import { FilesPage } from "./pages/app/FilesPage";
import { HistoryPage } from "./pages/app/HistoryPage";
import { KnowledgePage } from "./pages/app/KnowledgePage";
import { ModelsPage } from "./pages/app/ModelsPage";
import { NotificationsPage } from "./pages/app/NotificationsPage";
import { ProjectsPage } from "./pages/app/ProjectsPage";
import { ResearchPage } from "./pages/app/ResearchPage";
import { SettingsPage } from "./pages/app/SettingsPage";
import { UsagePage } from "./pages/app/UsagePage";
import { WorkflowsPage } from "./pages/app/WorkflowsPage";
import { AboutPage } from "./pages/public/AboutPage";
import { ContactPage } from "./pages/public/ContactPage";
import { FaqPage } from "./pages/public/FaqPage";
import { FeaturesPage } from "./pages/public/FeaturesPage";
import { ForgotPasswordPage } from "./pages/public/ForgotPasswordPage";
import { LandingPage } from "./pages/public/LandingPage";
import { PrivacyPage, TermsPage } from "./pages/public/LegalPages";
import { LoginPage } from "./pages/public/LoginPage";
import { PricingPage } from "./pages/public/PricingPage";
import { RegisterPage } from "./pages/public/RegisterPage";
import { ResetPasswordPage } from "./pages/public/ResetPasswordPage";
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
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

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
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/creative" element={<CreativePage />} />
          <Route path="/coding" element={<CodingPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/workflows" element={<WorkflowsPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/usage" element={<UsagePage />} />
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
