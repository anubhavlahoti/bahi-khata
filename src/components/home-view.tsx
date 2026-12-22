"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  MessageSquareText,
  ArrowRight,
  Clock,
  Wallet,
  TrendingUp,
  IndianRupee,
  Loader2,
} from "lucide-react";
import { CATEGORY_COLORS, formatINR, formatShortDate } from "@/lib/constants";
import type { AppView, ExpenseDTO, MemberBalanceDTO, SpaceDTO, UserDTO } from "./types";

interface HomeViewProps {
  space: SpaceDTO;
  activeUser: UserDTO;
  refreshKey: number;
  onNavigate: (view: AppView) => void;
  onOpenNewExpense: () => void;
  onOpenExpense: (expense: ExpenseDTO) => void;
}

interface SpaceOverviewResponse {
  overview: {
    monthSpentMinor: number;
    remainingMinor: number;
    percentUsed: number;
    pendingCount: number;
    poolTotalMinor: number;
    topCategories: Array<{ category: string; amountMinor: number; percent: number }>;
    recentExpenses: ExpenseDTO[];
  };
  balances: { memberBalances: MemberBalanceDTO[] };
}

export function HomeView({
  space,
  activeUser,
  refreshKey,
  onNavigate,
  onOpenNewExpense,
  onOpenExpense,
}: HomeViewProps) {
  const [data, setData] = useState<SpaceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/spaces/${space.id}`);
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, [space.id]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (loading && !data) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-sm text-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand" /> Loading overview…
      </div>
    );
  }

  const ov = data?.overview;
  if (!ov) return null;

  const myBalance = data.balances.memberBalances.find((b) => b.userId === activeUser.id)?.netMinor ?? 0;
  const pctClamped = Math.min(100, Math.max(0, ov.percentUsed));
  const overBudget = ov.remainingMinor < 0;

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.09em] text-brand">Overview</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
            {space.name}
          </h1>
          {space.description && <p className="mt-1 text-sm text-muted">{space.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate("chat")}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-brand shadow-xs transition hover:bg-lavender"
          >
            <MessageSquareText className="h-4 w-4" />
            Ask मुनीम जी
          </button>
          <button
            onClick={onOpenNewExpense}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-dark"
          >
            <Plus className="h-4 w-4" />
            Log expense
          </button>
        </div>
      </div>

      {/* Budget Hero Card */}
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              This month&apos;s spending
            </p>
            <div className="mt-1.5 font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {formatINR(ov.monthSpentMinor)}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                overBudget
                  ? "bg-[#fcebed] text-[#b54759]"
                  : ov.percentUsed >= 80
                    ? "bg-[#fdf6e7] text-[#8b5d22]"
                    : "bg-sage-soft text-sage"
              }`}
            >
              {overBudget
                ? `${formatINR(Math.abs(ov.remainingMinor))} over budget`
                : `${formatINR(ov.remainingMinor)} left`}
            </span>
            <p className="mt-1 text-xs text-muted">
              of {formatINR(space.monthlyBudgetMinor)} monthly budget ({ov.percentUsed}%)
            </p>
          </div>
        </div>

        <div
          className="mt-5 h-3.5 w-full overflow-hidden rounded-full bg-lavender"
          role="meter"
          aria-label="Monthly budget progress"
          aria-valuenow={pctClamped}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              overBudget ? "bg-[#b54759]" : ov.percentUsed >= 80 ? "bg-[#d4973b]" : "bg-brand"
            }`}
            style={{ width: `${pctClamped}%` }}
          />
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <button
            onClick={() => onNavigate("spaces")}
            className="rounded-2xl border border-line bg-white p-5 text-left transition hover:border-brand/40"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted">
              <span>Shared pool</span>
              <Wallet className="h-4 w-4 text-brand" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums">{formatINR(ov.poolTotalMinor)}</div>
            <p className="mt-1 text-xs text-muted">Total contributions logged</p>
          </button>

          <button
            onClick={() => onNavigate("expenses")}
            className="rounded-2xl border border-line bg-white p-5 text-left transition hover:border-brand/40"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted">
              <span>Recent entries</span>
              <Clock className="h-4 w-4 text-accent" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums">{ov.recentExpenses.length}</div>
            <p className="mt-1 text-xs text-muted">Tap to open ledger</p>
          </button>

        <button
          onClick={() => onNavigate("spaces")}
          className="rounded-2xl border border-line bg-white p-5 text-left shadow-xs transition hover:border-brand/40"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Your net balance</span>
            <TrendingUp className="h-4 w-4 text-sage" />
          </div>
          <div
            className={`mt-2 font-serif text-2xl font-bold ${
              myBalance > 50 ? "text-sage" : myBalance < -50 ? "text-[#b54759]" : "text-ink"
            }`}
          >
            {myBalance > 50
              ? `+${formatINR(myBalance)}`
              : myBalance < -50
                ? `-${formatINR(Math.abs(myBalance))}`
                : "Settled"}
          </div>
          <p className="mt-1 text-xs text-muted">
            {myBalance > 50
              ? "Others owe you"
              : myBalance < -50
                ? "You owe in this space"
                : "Even across members"}
          </p>
        </button>
      </div>

      {/* Bottom 2-column grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Recent expenses */}
        <section className="rounded-3xl border border-line bg-white p-5 shadow-xs lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold">Recent expenses</h2>
            <button
              onClick={() => onNavigate("expenses")}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {ov.recentExpenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              No expenses yet — tell मुनीम जी what you spent!
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {ov.recentExpenses.map((e) => (
                <li key={e.id}>
                  <button
                    onClick={() => onOpenExpense(e)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-paper"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: CATEGORY_COLORS[e.category] ?? "#0f4c3a" }}
                      >
                        <IndianRupee className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="truncate text-sm font-semibold">{e.title}</strong>
                          {e.status === "PENDING" && (
                            <span className="shrink-0 rounded-full bg-[#fdf6e7] px-2 py-0.5 text-[10px] font-bold text-[#8b5d22]">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {e.category} · {e.paidBy.name} paid · {formatShortDate(e.expenseDate)}
                        </div>
                      </div>
                    </div>
                    <strong className="shrink-0 text-sm font-bold">{formatINR(e.amountMinor)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Top categories */}
        <section className="rounded-3xl border border-line bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold">Top categories</h2>
            <button
              onClick={() => onNavigate("expenses")}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
            >
              Ledger <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {ov.topCategories.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Log expenses to see breakdown.</p>
          ) : (
            <div className="space-y-3.5">
              {ov.topCategories.slice(0, 5).map((c) => (
                <div key={c.category}>
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                    <span>{c.category}</span>
                    <span className="text-muted">
                      {formatINR(c.amountMinor)} ({c.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-lavender">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, c.percent)}%`,
                        backgroundColor: CATEGORY_COLORS[c.category] ?? "#0f4c3a",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
