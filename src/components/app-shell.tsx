"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MessageSquare,
  LayoutDashboard,
  ReceiptText,
  Users,
  Settings,
  ChevronDown,
  Plus,
  Loader2,
  Cpu,
} from "lucide-react";
import { BrandLogo, SpaceIcon, UserAvatar } from "./brand-logo";
import { ChatView } from "./chat-view";
import { HomeView } from "./home-view";
import { ExpensesView } from "./expenses-view";
import { SpacesView } from "./spaces-view";
import { SettingsView } from "./settings-view";
import { ExpenseModal } from "./expense-modal";
import { OnboardingWizard } from "./onboarding-wizard";
import type { AppView, BootstrapDTO, ExpenseDTO } from "./types";

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: "chat", label: "मुनीम जी", icon: MessageSquare },
  { id: "home", label: "Overview", icon: LayoutDashboard },
  { id: "expenses", label: "Expenses", icon: ReceiptText },
  { id: "spaces", label: "Spaces", icon: Users },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AppShell() {
  const searchParams = useSearchParams();
  const initialView = (searchParams.get("view") as AppView | null) || "chat";
  const validInitial: AppView = NAV_ITEMS.some((i) => i.id === initialView) ? initialView : "chat";

  const [view, setView] = useState<AppView>(validInitial);
  const [data, setData] = useState<BootstrapDTO | null>(null);
  const [activeSpaceId, setActiveSpaceId] = useState<string>("");
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [showFreshSetup, setShowFreshSetup] = useState(false);

  const loadBootstrap = useCallback(async () => {
    const res = await fetch("/api/bootstrap", { cache: "no-store" });
    const json = (await res.json()) as BootstrapDTO;
    setData(json);
    setActiveSpaceId((prev) =>
      prev && json.spaces.some((s) => s.id === prev) ? prev : json.spaces[0]?.id || ""
    );
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleDataChanged = useCallback(() => {
    setRefreshKey((k) => k + 1);
    loadBootstrap();
  }, [loadBootstrap]);

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper">
        <BrandLogo />
        <div className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-brand" />
          Loading बही-खाता…
        </div>
      </div>
    );
  }

  // First-run onboarding OR user clicked "Start fresh setup" in Settings
  if (!data.onboardingComplete || showFreshSetup) {
    return (
      <OnboardingWizard
        isResetMode={showFreshSetup}
        onCancelReset={() => setShowFreshSetup(false)}
        onSkip={
          !showFreshSetup && data.spaces.length > 0
            ? async () => {
                await fetch("/api/setup", { method: "PATCH" });
                loadBootstrap();
              }
            : undefined
        }
        onComplete={async (primarySpaceId) => {
          setShowFreshSetup(false);
          setActiveSpaceId(primarySpaceId);
          setView("chat");
          setRefreshKey((k) => k + 1);
          await loadBootstrap();
        }}
      />
    );
  }

  const activeSpace = data.spaces.find((s) => s.id === activeSpaceId) ?? data.spaces[0];
  if (!activeSpace) return null;

  function openNewExpense() {
    setEditingExpense(null);
    setModalOpen(true);
  }

  function openExpense(expense: ExpenseDTO) {
    setEditingExpense(expense);
    setModalOpen(true);
  }

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-3.5 py-5 md:flex">
        <Link href="/" className="mb-6 px-2">
          <BrandLogo />
        </Link>

        {/* Space Switcher */}
        <div className="relative mb-5">
          <button
            onClick={() => setSpaceMenuOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-paper px-2.5 py-2 text-left transition hover:border-brand/40"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: activeSpace.color }}
              >
                <SpaceIcon icon={activeSpace.icon} className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <strong className="block truncate text-[13px] font-bold leading-tight">
                  {activeSpace.name}
                </strong>
                <small className="text-[11px] text-muted">
                  {activeSpace.members.length} member{activeSpace.members.length !== 1 ? "s" : ""}
                </small>
              </span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
          </button>

          {spaceMenuOpen && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-line bg-white p-1 shadow-lg">
              {data.spaces.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setActiveSpaceId(s.id);
                    setSpaceMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    s.id === activeSpace.id ? "bg-lavender font-bold text-brand" : "hover:bg-paper"
                  }`}
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-white"
                    style={{ backgroundColor: s.color }}
                  >
                    <SpaceIcon icon={s.icon} className="h-3 w-3" />
                  </span>
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
              <button
                onClick={() => {
                  setSpaceMenuOpen(false);
                  setView("spaces");
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-2.5 py-2 text-xs font-semibold text-brand hover:bg-paper"
              >
                <Plus className="h-3.5 w-3.5" /> New space
              </button>
            </div>
          )}
        </div>

        {/* Focused Day-One Navigation */}
        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.filter((i) => i.id !== "settings").map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  active
                    ? "bg-brand text-white"
                    : "text-muted hover:bg-paper hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Bottom Controls */}
        <div className="mt-4 space-y-2 border-t border-line pt-3">
          <button
            onClick={() => setView("settings")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
              view === "settings"
                ? "bg-brand text-white"
                : "text-muted hover:bg-paper hover:text-ink"
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {data.ollama.online ? data.ollama.activeModel : "Settings"}
              </span>
            </span>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                data.ollama.online ? "bg-[#22a06b]" : "bg-accent"
              }`}
            />
          </button>

          <button
            onClick={() => setView("settings")}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-paper"
          >
            <UserAvatar
              name={data.activeUser.name}
              color={data.activeUser.avatarColor}
              size={28}
            />
            <div className="min-w-0">
              <strong className="block truncate text-xs font-bold">{data.activeUser.name}</strong>
              <small className="block truncate text-[11px] text-muted">Active profile</small>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-line bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/">
            <BrandLogo />
          </Link>
          <select
            value={activeSpace.id}
            onChange={(e) => setActiveSpaceId(e.target.value)}
            className="max-w-[150px] truncate rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-semibold text-ink outline-none"
          >
            {data.spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-8 md:pt-7">
          {view === "chat" && (
            <ChatView
              space={activeSpace}
              activeUser={data.activeUser}
              ollama={data.ollama}
              onExpenseChanged={handleDataChanged}
              onOpenExpense={openExpense}
            />
          )}
          {view === "home" && (
            <HomeView
              space={activeSpace}
              activeUser={data.activeUser}
              refreshKey={refreshKey}
              onNavigate={setView}
              onOpenNewExpense={openNewExpense}
              onOpenExpense={openExpense}
            />
          )}
          {view === "expenses" && (
            <ExpensesView
              space={activeSpace}
              refreshKey={refreshKey}
              onOpenNewExpense={openNewExpense}
              onOpenExpense={openExpense}
            />
          )}
          {view === "spaces" && (
            <SpacesView
              spaces={data.spaces}
              activeSpace={activeSpace}
              activeUser={data.activeUser}
              refreshKey={refreshKey}
              onSelectSpace={setActiveSpaceId}
              onDataChanged={handleDataChanged}
            />
          )}
          {view === "settings" && (
            <SettingsView
              space={activeSpace}
              users={data.users}
              activeUser={data.activeUser}
              ollama={data.ollama}
              ollamaBaseUrl={data.settings.ollamaBaseUrl}
              ollamaModel={data.settings.ollamaModel}
              onChanged={handleDataChanged}
              onStartFresh={() => setShowFreshSetup(true)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-line bg-white/95 px-1 py-2 backdrop-blur md:hidden"
        aria-label="Primary navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-semibold transition ${
                active ? "text-brand" : "text-muted"
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <ExpenseModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        space={activeSpace}
        activeUser={data.activeUser}
        expense={editingExpense}
        onSaved={handleDataChanged}
      />
    </div>
  );
}
