"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Check,
  Copy,
  UserPlus,
  Wallet,
  ArrowRight,
  Loader2,
  X,
  Trash2,
} from "lucide-react";
import { SpaceIcon, UserAvatar } from "./brand-logo";
import { SPACE_TYPES, formatINR, formatShortDate } from "@/lib/constants";
import type {
  ContributionDTO,
  MemberBalanceDTO,
  SettlementTransferDTO,
  SpaceDTO,
  UserDTO,
} from "./types";

interface SpacesViewProps {
  spaces: SpaceDTO[];
  activeSpace: SpaceDTO;
  activeUser: UserDTO;
  refreshKey: number;
  onSelectSpace: (id: string) => void;
  onDataChanged: () => void;
}

export function SpacesView({
  spaces,
  activeSpace,
  activeUser,
  refreshKey,
  onSelectSpace,
  onDataChanged,
}: SpacesViewProps) {
  const [balances, setBalances] = useState<{
    memberBalances: MemberBalanceDTO[];
    transfers: SettlementTransferDTO[];
  }>({ memberBalances: [], transfers: [] });
  const [contributions, setContributions] = useState<ContributionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Modals / forms
  const [showNewSpace, setShowNewSpace] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("TRIP");
  const [newBudget, setNewBudget] = useState("25000");
  const [newThreshold, setNewThreshold] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [contribUserId, setContribUserId] = useState(activeUser.id);
  const [contribAmount, setContribAmount] = useState("");
  const [contribNote, setContribNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/spaces/${activeSpace.id}`);
      const json = await res.json();
      setBalances(json.balances ?? { memberBalances: [], transfers: [] });
      setContributions(json.contributions ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeSpace.id]);

  useEffect(() => {
    setContribUserId(activeUser.id);
    load();
  }, [load, refreshKey, activeUser.id]);

  async function createSpace(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          type: newType,
          monthlyBudgetRupees: parseFloat(newBudget) || 25000,
          requireApprovalAboveRupees: newThreshold ? parseFloat(newThreshold) : null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.space?.id) {
        setShowNewSpace(false);
        setNewName("");
        setNewThreshold("");
        onDataChanged();
        onSelectSpace(data.space.id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!memberName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/spaces/${activeSpace.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: memberName.trim(),
          phone: memberPhone.trim() || undefined,
        }),
      });
      if (res.ok) {
        setMemberName("");
        setMemberPhone("");
        onDataChanged();
        load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function addContribution(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseFloat(contribAmount);
    if (Number.isNaN(amt) || amt <= 0) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/spaces/${activeSpace.id}/contributions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: contribUserId,
          amountRupees: amt,
          note: contribNote.trim() || null,
        }),
      });
      if (res.ok) {
        setContribAmount("");
        setContribNote("");
        onDataChanged();
        load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function settleTransfer(t: SettlementTransferDTO) {
    setBusy(true);
    try {
      await fetch(`/api/spaces/${activeSpace.id}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromUserId: t.fromUserId,
          toUserId: t.toUserId,
          amountMinor: t.amountMinor,
        }),
      });
      onDataChanged();
      load();
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(userId: string, name: string) {
    if (!confirm(`Remove ${name} from ${activeSpace.name}?`)) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/spaces/${activeSpace.id}/members?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onDataChanged();
        load();
      }
    } finally {
      setBusy(false);
    }
  }

  function copyInvite() {
    navigator.clipboard?.writeText(activeSpace.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.09em] text-brand">Workspaces</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-[-0.03em]">Spaces</h1>
          <p className="mt-1 text-sm text-muted">
            Separate personal, family, flatmate, and trip budgets with automatic splits &amp; pools.
          </p>
        </div>
        <button
          onClick={() => setShowNewSpace(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
        >
          <Plus className="h-4 w-4" />
          New space
        </button>
      </div>

      {/* Space Switcher Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {spaces.map((s) => {
          const isCurrent = s.id === activeSpace.id;
          return (
            <button
              key={s.id}
              onClick={() => onSelectSpace(s.id)}
              className={`rounded-2xl border p-5 text-left transition ${
                isCurrent
                  ? "border-brand bg-white ring-2 ring-brand/15 shadow-sm"
                  : "border-line bg-white/80 hover:border-brand/40 hover:bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: s.color }}
                >
                  <SpaceIcon icon={s.icon} className="h-5 w-5" />
                </span>
                {isCurrent && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-0.5 text-[11px] font-bold text-brand">
                    <Check className="h-3 w-3" /> Active
                  </span>
                )}
              </div>
              <h2 className="mt-3 font-serif text-lg font-bold">{s.name}</h2>
              <p className="text-xs text-muted">
                {SPACE_TYPES.find((t) => t.value === s.type)?.label ?? s.type} · {s.members.length}{" "}
                member{s.members.length !== 1 ? "s" : ""}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                <span className="text-muted">This month</span>
                <strong className="font-bold text-ink">
                  {formatINR(s.monthSpentMinor ?? 0)}{" "}
                  <span className="font-normal text-muted">/ {formatINR(s.monthlyBudgetMinor)}</span>
                </strong>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Space Details: Balances + Members + Pool */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Balances / Who owes whom */}
        <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold">Balances &amp; settle up</h2>
            <span className="text-xs font-medium text-muted">{activeSpace.name}</span>
          </div>
          {loading ? (
            <div className="py-8 text-center text-sm text-muted">
              <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {balances.memberBalances.map((b) => (
                  <div
                    key={b.userId}
                    className="flex items-center justify-between rounded-xl bg-paper px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={b.name} color={b.avatarColor} size={30} />
                      <div>
                        <strong className="block leading-tight">{b.name}</strong>
                        <small className="text-xs text-muted">
                          Paid {formatINR(b.totalPaidMinor)} · Share {formatINR(b.totalShareMinor)}
                        </small>
                      </div>
                    </div>
                    <strong
                      className={`text-sm font-bold ${
                        b.netMinor > 50 ? "text-sage" : b.netMinor < -50 ? "text-[#b54759]" : "text-muted"
                      }`}
                    >
                      {b.netMinor > 50
                        ? `+${formatINR(b.netMinor)}`
                        : b.netMinor < -50
                          ? `-${formatINR(Math.abs(b.netMinor))}`
                          : "₹0"}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="border-t border-line pt-3">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
                  Suggested settlements
                </div>
                {balances.transfers.length === 0 ? (
                  <p className="rounded-xl bg-sage-soft px-3.5 py-2.5 text-xs font-semibold text-sage">
                    Everyone is settled up!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {balances.transfers.map((t, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm"
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <strong>{t.fromName}</strong>
                          <ArrowRight className="h-3.5 w-3.5 text-muted" />
                          <strong>{t.toName}</strong>
                          <span className="font-bold text-brand">{formatINR(t.amountMinor)}</span>
                        </span>
                        <button
                          disabled={busy}
                          onClick={() => settleTransfer(t)}
                          className="rounded-lg bg-sage px-3 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          Mark settled
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Members & Invite */}
        <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-bold">Members</h2>
            <button
              onClick={copyInvite}
              className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-3 py-1 text-xs font-bold text-brand transition hover:bg-lavender-deep"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied!" : activeSpace.inviteCode}
            </button>
          </div>
          <ul className="space-y-2">
            {activeSpace.members.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-xl bg-paper px-3.5 py-2.5 text-sm"
              >
                <span className="flex items-center gap-2.5">
                  <UserAvatar name={m.user.name} color={m.user.avatarColor} size={30} />
                  <span>
                    <strong className="block leading-tight">{m.user.name}</strong>
                    <small className="text-xs text-muted">
                      {m.user.phone || m.user.email}
                    </small>
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-muted">
                    {m.role}
                  </span>
                  {activeSpace.members.length > 1 && m.role !== "OWNER" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeMember(m.userId, m.user.name)}
                      className="rounded-lg p-1 text-muted transition hover:bg-[#fcebed] hover:text-[#b54759]"
                      title={`Remove ${m.user.name}`}
                      aria-label={`Remove ${m.user.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>

          <form onSubmit={addMember} className="mt-4 space-y-2 border-t border-line pt-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
              <UserPlus className="h-3.5 w-3.5 text-brand" /> Add member
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Name (e.g. Rohan)"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
                required
              />
              <input
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                placeholder="WhatsApp +91… (optional)"
                className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
              >
                Add
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Shared Pool / Contributions */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage-soft text-sage">
              <Wallet className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold">Shared pool contributions</h2>
              <p className="text-xs text-muted">
                Track kitty deposits or monthly household contributions.
              </p>
            </div>
          </div>
          <div className="font-serif text-xl font-bold text-brand">
            {formatINR(contributions.reduce((s, c) => s + c.amountMinor, 0))}
          </div>
        </div>

        <form onSubmit={addContribution} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <select
            value={contribUserId}
            onChange={(e) => setContribUserId(e.target.value)}
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none"
          >
            {activeSpace.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            step="1"
            value={contribAmount}
            onChange={(e) => setContribAmount(e.target.value)}
            placeholder="Amount (₹)"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
            required
          />
          <input
            value={contribNote}
            onChange={(e) => setContribNote(e.target.value)}
            placeholder="Note (e.g. Monthly pool)"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-sage px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            + Add contribution
          </button>
        </form>

        {contributions.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted">No pool contributions logged yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {contributions.slice(0, 8).map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="flex items-center gap-2.5">
                  <UserAvatar name={c.user.name} color={c.user.avatarColor} size={26} />
                  <span>
                    <strong className="font-semibold">{c.user.name}</strong>
                    <span className="ml-2 text-xs text-muted">
                      {c.note || "Contribution"} · {formatShortDate(c.contributedAt)}
                    </span>
                  </span>
                </span>
                <strong className="font-bold text-sage">{formatINR(c.amountMinor)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* New Space Modal */}
      {showNewSpace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141917]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-3xl border border-line bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-serif text-xl font-bold">Create a space</h2>
              <button
                onClick={() => setShowNewSpace(false)}
                className="rounded-xl p-1.5 text-muted hover:bg-lavender"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={createSpace} className="space-y-4 p-5">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">Space name</span>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Flatmates 402, Ladakh trip"
                  className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">Type</span>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                >
                  {SPACE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-muted">Monthly budget (₹)</span>
                  <input
                    type="number"
                    min="100"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                    required
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-muted">Approval over (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={newThreshold}
                    onChange={(e) => setNewThreshold(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSpace(false)}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
                >
                  Create space
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
