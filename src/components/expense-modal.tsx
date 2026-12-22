"use client";

import { useState, useEffect } from "react";
import { X, Trash2, CheckCircle2, XCircle, ReceiptText, Loader2 } from "lucide-react";
import { EXPENSE_CATEGORIES, formatINR } from "@/lib/constants";
import type { ExpenseDTO, SpaceDTO, UserDTO } from "./types";
import { UserAvatar } from "./brand-logo";

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  space: SpaceDTO;
  activeUser: UserDTO;
  expense?: ExpenseDTO | null; // null = create mode
  onSaved: () => void;
}

export function ExpenseModal({
  open,
  onClose,
  space,
  activeUser,
  expense,
  onSaved,
}: ExpenseModalProps) {
  const isEdit = Boolean(expense);
  const [title, setTitle] = useState("");
  const [merchant, setMerchant] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [category, setCategory] = useState<string>("Dining");
  const [paidById, setPaidById] = useState(activeUser.id);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [splitUserIds, setSplitUserIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (expense) {
      setTitle(expense.title);
      setMerchant(expense.merchant ?? "");
      setAmountRupees((expense.amountMinor / 100).toString());
      setCategory(expense.category);
      setPaidById(expense.paidById);
      setExpenseDate(new Date(expense.expenseDate).toISOString().slice(0, 10));
      setNote(expense.note ?? "");
      setSplitUserIds(expense.splits.map((s) => s.userId));
    } else {
      setTitle("");
      setMerchant("");
      setAmountRupees("");
      setCategory("Dining");
      setPaidById(activeUser.id);
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setNote("");
      setSplitUserIds(space.members.map((m) => m.userId));
    }
  }, [open, expense, activeUser.id, space.members]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseFloat(amountRupees);
    if (!title.trim() || Number.isNaN(amt) || amt <= 0) {
      setError("Please enter a valid title and positive amount.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = isEdit ? `/api/expenses/${expense!.id}` : "/api/expenses";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? {} : { spaceId: space.id, source: "MANUAL", splitUserIds }),
          title: title.trim(),
          merchant: merchant.trim() || null,
          amountRupees: amt,
          category,
          paidById,
          expenseDate,
          note: note.trim() || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not save expense");
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save expense");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!expense || !confirm("Remove this expense?")) return;
    setSaving(true);
    try {
      await fetch(`/api/expenses/${expense.id}`, { method: "DELETE" });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(status: "APPROVED" | "REJECTED") {
    if (!expense) return;
    setSaving(true);
    try {
      await fetch(`/api/expenses/${expense.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  function toggleSplit(uid: string) {
    setSplitUserIds((prev) =>
      prev.includes(uid) ? (prev.length > 1 ? prev.filter((id) => id !== uid) : prev) : [...prev, uid]
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#141917]/40 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line bg-white shadow-2xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-bold">{isEdit ? "Expense details" : "Log expense"}</h2>
            <p className="text-xs text-muted">{space.name}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-muted transition hover:bg-lavender hover:text-brand"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {expense?.status === "PENDING" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ecc98c] bg-[#fdf6e7] px-4 py-3 text-sm">
              <span className="font-semibold text-[#8b5d22]">Awaiting approval</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleStatus("APPROVED")}
                  className="inline-flex items-center gap-1 rounded-lg bg-sage px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleStatus("REJECTED")}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#b54759] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </div>
          )}

          {expense?.receiptUrl && (
            <div className="overflow-hidden rounded-2xl border border-line bg-paper-soft p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-brand">
                <ReceiptText className="h-3.5 w-3.5" /> Attached receipt
              </div>
              {expense.receiptUrl.toLowerCase().endsWith(".pdf") ? (
                <a
                  href={expense.receiptUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-semibold text-brand underline"
                >
                  Open PDF receipt ↗
                </a>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={expense.receiptUrl}
                  alt="Receipt preview"
                  className="max-h-56 w-full rounded-xl object-contain bg-white"
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-muted">What was it for?</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dinner with everyone"
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">Amount (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">Date</span>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">Paid by</span>
              <select
                value={paidById}
                onChange={(e) => setPaidById(e.target.value)}
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              >
                {space.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} {m.userId === activeUser.id ? "(You)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-muted">Merchant (optional)</span>
              <input
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="e.g. BigBasket, Uber, Toit"
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-muted">Note (optional)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Add any context or details…"
                className="w-full resize-none rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </label>
          </div>

          {/* Splits display / selector */}
          {space.members.length > 1 && (
            <div className="rounded-2xl border border-line bg-paper-soft p-3.5">
              <div className="mb-2 text-xs font-semibold text-muted">
                {isEdit ? "Split breakdown" : "Split equally among"}
              </div>
              {isEdit && expense ? (
                <div className="space-y-2">
                  {expense.splits.map((s) => (
                    <div key={s.id} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <UserAvatar name={s.user.name} color={s.user.avatarColor} size={24} />
                        <span>{s.user.name}</span>
                        {s.settled && (
                          <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-bold text-sage">
                            {s.userId === expense.paidById ? "Paid" : "Settled"}
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">{formatINR(s.amountMinor)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {space.members.map((m) => {
                    const checked = splitUserIds.includes(m.userId);
                    return (
                      <button
                        key={m.userId}
                        type="button"
                        onClick={() => toggleSplit(m.userId)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          checked
                            ? "border-brand bg-brand text-white"
                            : "border-line bg-white text-muted hover:border-brand/40"
                        }`}
                      >
                        {m.user.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {error && <p className="rounded-xl bg-[#fcebed] px-3.5 py-2 text-xs font-medium text-[#b54759]">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-2">
            {isEdit ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#b54759] transition hover:bg-[#fcebed]"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition hover:bg-lavender"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEdit ? "Save changes" : "Add expense"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
