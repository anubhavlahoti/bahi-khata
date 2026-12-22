"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  Download,
  Plus,
  ReceiptText,
  MessageCircle,
  Loader2,
  IndianRupee,
} from "lucide-react";
import { CATEGORY_COLORS, EXPENSE_CATEGORIES, formatINR, formatShortDate } from "@/lib/constants";
import type { ExpenseDTO, SpaceDTO } from "./types";

interface ExpensesViewProps {
  space: SpaceDTO;
  refreshKey: number;
  onOpenNewExpense: () => void;
  onOpenExpense: (expense: ExpenseDTO) => void;
}

export function ExpensesView({
  space,
  refreshKey,
  onOpenNewExpense,
  onOpenExpense,
}: ExpensesViewProps) {
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");
  const [payerId, setPayerId] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ spaceId: space.id });
      if (q.trim()) sp.set("q", q.trim());
      if (category !== "ALL") sp.set("category", category);
      if (payerId !== "ALL") sp.set("payerId", payerId);
      if (status !== "ALL") sp.set("status", status);
      const res = await fetch(`/api/expenses?${sp.toString()}`);
      const json = await res.json();
      setExpenses(json.expenses ?? []);
    } finally {
      setLoading(false);
    }
  }, [space.id, q, category, payerId, status]);

  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [load, refreshKey]);

  const totalMinor = expenses
    .filter((e) => e.status !== "REJECTED")
    .reduce((sum, e) => sum + e.amountMinor, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.09em] text-brand">Ledger</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-[-0.03em]">Expenses</h1>
          <p className="mt-1 text-sm text-muted">
            {expenses.length} entries · Total {formatINR(totalMinor)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/expenses?spaceId=${encodeURIComponent(space.id)}&format=csv`}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm font-semibold text-ink transition hover:bg-lavender"
          >
            <Download className="h-4 w-4 text-brand" />
            Export CSV
          </a>
          <button
            onClick={onOpenNewExpense}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
          >
            <Plus className="h-4 w-4" />
            Log expense
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-line bg-white p-3.5 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, merchant…"
            className="w-full rounded-xl border border-line bg-paper py-2 pl-9 pr-3 text-sm outline-none focus:border-brand"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
        >
          <option value="ALL">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={payerId}
          onChange={(e) => setPayerId(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
        >
          <option value="ALL">All payers</option>
          {space.members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
        >
          <option value="ALL">All statuses</option>
          <option value="APPROVED">Approved</option>
          <option value="PENDING">Pending approval</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Table / List */}
      <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-muted">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand" /> Loading expenses…
          </div>
        ) : expenses.length === 0 ? (
          <div className="py-14 text-center text-sm text-muted">
            No matching expenses found. Try clearing your filters or ask मुनीम जी to log one.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {expenses.map((e) => (
              <button
                key={e.id}
                onClick={() => onOpenExpense(e)}
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition hover:bg-paper sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: CATEGORY_COLORS[e.category] ?? "#0f4c3a" }}
                  >
                    <IndianRupee className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="truncate text-sm font-semibold">{e.title}</strong>
                      {e.source === "RECEIPT" && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-lavender px-1.5 py-0.5 text-[10px] font-bold text-brand">
                          <ReceiptText className="h-2.5 w-2.5" /> Receipt
                        </span>
                      )}
                      {e.source === "WHATSAPP" && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sage-soft px-1.5 py-0.5 text-[10px] font-bold text-sage">
                          <MessageCircle className="h-2.5 w-2.5" /> WA
                        </span>
                      )}
                      {e.status === "PENDING" && (
                        <span className="rounded-full bg-[#fdf6e7] px-2 py-0.5 text-[10px] font-bold text-[#8b5d22]">
                          Pending
                        </span>
                      )}
                      {e.status === "REJECTED" && (
                        <span className="rounded-full bg-[#fcebed] px-2 py-0.5 text-[10px] font-bold text-[#b54759]">
                          Rejected
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {e.category}
                      {e.merchant ? ` · ${e.merchant}` : ""} · {e.paidBy.name} paid ·{" "}
                      {formatShortDate(e.expenseDate)}
                    </div>
                  </div>
                </div>
                <strong
                  className={`shrink-0 text-sm font-bold sm:text-[15px] ${
                    e.status === "REJECTED" ? "text-muted line-through" : "text-ink"
                  }`}
                >
                  {formatINR(e.amountMinor)}
                </strong>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
