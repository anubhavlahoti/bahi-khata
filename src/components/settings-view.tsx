"use client";

import { useState, useEffect } from "react";
import {
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Send,
  Loader2,
  UserCheck,
  RotateCcw,
} from "lucide-react";
import type { OllamaStatusDTO, SpaceDTO, UserDTO } from "./types";
import { UserAvatar } from "./brand-logo";

interface SettingsViewProps {
  space: SpaceDTO;
  users: UserDTO[];
  activeUser: UserDTO;
  ollama: OllamaStatusDTO | null;
  ollamaBaseUrl: string;
  ollamaModel: string;
  onChanged: () => void;
  onStartFresh: () => void;
}

export function SettingsView({
  space,
  users,
  activeUser,
  ollama,
  ollamaBaseUrl,
  ollamaModel,
  onChanged,
  onStartFresh,
}: SettingsViewProps) {
  const [profileName, setProfileName] = useState(activeUser.name);
  const [profilePhone, setProfilePhone] = useState(activeUser.phone || "");
  const [profileEmail, setProfileEmail] = useState(activeUser.email);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [spaceName, setSpaceName] = useState(space.name);
  const [budget, setBudget] = useState(String(Math.round(space.monthlyBudgetMinor / 100)));
  const [threshold, setThreshold] = useState(
    space.requireApprovalAboveMinor ? String(Math.round(space.requireApprovalAboveMinor / 100)) : ""
  );
  const [baseUrl, setBaseUrl] = useState(ollamaBaseUrl);
  const [model, setModel] = useState(ollamaModel);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // WhatsApp Webhook Simulator
  const [waText, setWaText] = useState("Coffee & sandwich was ₹480, I paid");
  const [waPhone, setWaPhone] = useState(activeUser.phone || "+919800000001");
  const [waSending, setWaSending] = useState(false);
  const [waReply, setWaReply] = useState<{ reply: string; provider: string } | null>(null);

  useEffect(() => {
    setSpaceName(space.name);
    setBudget(String(Math.round(space.monthlyBudgetMinor / 100)));
    setThreshold(
      space.requireApprovalAboveMinor ? String(Math.round(space.requireApprovalAboveMinor / 100)) : ""
    );
  }, [space]);

  useEffect(() => {
    setProfileName(activeUser.name);
    setProfilePhone(activeUser.phone || "");
    setProfileEmail(activeUser.email);
    if (activeUser.phone) setWaPhone(activeUser.phone);
  }, [activeUser]);

  useEffect(() => {
    setBaseUrl(ollamaBaseUrl);
    setModel(ollamaModel);
  }, [ollamaBaseUrl, ollamaModel]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profileName.trim()) return;
    setSaving(true);
    setProfileError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profileName.trim(),
          phone: profilePhone.trim() || null,
          email: profileEmail.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update profile");
      onChanged();
      flash("Profile updated!");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not update profile");
    } finally {
      setSaving(false);
    }
  }

  function flash(msg: string) {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(null), 2500);
  }

  async function saveSpace(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch(`/api/spaces/${space.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: spaceName.trim(),
          monthlyBudgetRupees: parseFloat(budget) || 25000,
          requireApprovalAboveRupees: threshold ? parseFloat(threshold) : null,
        }),
      });
      onChanged();
      flash("Space settings saved!");
    } finally {
      setSaving(false);
    }
  }

  async function saveLlm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ollamaBaseUrl: baseUrl.trim(), ollamaModel: model.trim() }),
      });
      onChanged();
      flash("Local LLM configuration updated!");
    } finally {
      setSaving(false);
    }
  }

  async function refreshOllama() {
    setChecking(true);
    try {
      await fetch(`/api/ollama/status?baseUrl=${encodeURIComponent(baseUrl)}`);
      onChanged();
    } finally {
      setChecking(false);
    }
  }

  async function switchUser(email: string) {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activeUserEmail: email }),
    });
    onChanged();
    flash("Switched active profile!");
  }

  async function testWhatsAppWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!waText.trim()) return;
    setWaSending(true);
    setWaReply(null);
    try {
      const res = await fetch("/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: waPhone,
          text: waText.trim(),
          spaceId: space.id,
        }),
      });
      const json = await res.json();
      setWaReply({ reply: json.reply || json.error || "Done", provider: json.provider || "webhook" });
      onChanged();
    } finally {
      setWaSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.09em] text-brand">Configuration</p>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-[-0.03em]">Settings</h1>
        </div>
        {savedMsg && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3.5 py-1.5 text-xs font-bold text-sage">
            <CheckCircle2 className="h-3.5 w-3.5" /> {savedMsg}
          </span>
        )}
      </div>

      {/* Your Profile (Editable!) */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UserAvatar name={activeUser.name} color={activeUser.avatarColor} size={36} />
            <div>
              <h2 className="text-lg font-bold">Your profile</h2>
              <p className="text-xs text-muted">
                Update your name, WhatsApp number, or email anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onStartFresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-accent hover:text-accent"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Start fresh setup
          </button>
        </div>

        <form onSubmit={saveProfile} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Your name</span>
            <input
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">WhatsApp / phone</span>
            <input
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Email</span>
            <input
              type="email"
              value={profileEmail}
              onChange={(e) => setProfileEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
            />
          </label>
          {profileError && (
            <p className="sm:col-span-3 rounded-xl bg-[#fcebed] px-3 py-2 text-xs font-medium text-[#b54759]">
              {profileError}
            </p>
          )}
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              Save profile
            </button>
          </div>
        </form>
      </section>

      {/* Local Ollama Config */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lavender text-brand">
              <Cpu className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold">Local LLM (Ollama)</h2>
              <p className="text-xs text-muted">
                Runs privately on your laptop — powers chat extraction, Q&amp;A, and receipt vision.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {ollama?.online ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-soft px-3 py-1 text-xs font-bold text-sage">
                <CheckCircle2 className="h-3.5 w-3.5" /> Connected ({ollama.latencyMs ?? 0}ms)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fcebed] px-3 py-1 text-xs font-bold text-[#b54759]">
                <AlertCircle className="h-3.5 w-3.5" /> Offline
              </span>
            )}
            <button
              type="button"
              onClick={refreshOllama}
              disabled={checking}
              className="rounded-xl border border-line p-2 text-muted hover:bg-lavender hover:text-brand"
              title="Refresh Ollama status"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <form onSubmit={saveLlm} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Ollama Base URL</span>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Model</span>
            {ollama?.models && ollama.models.length > 0 ? (
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              >
                {ollama.models.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name} {m.parameterSize ? `(${m.parameterSize})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              />
            )}
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              Save LLM settings
            </button>
          </div>
        </form>
      </section>

      {/* Space Settings */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <h2 className="mb-4 font-serif text-lg font-bold">Active space settings</h2>
        <form onSubmit={saveSpace} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Space name</span>
            <input
              value={spaceName}
              onChange={(e) => setSpaceName(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">Monthly budget (₹)</span>
            <input
              type="number"
              min="100"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">
              Approval threshold (₹)
            </span>
            <input
              type="number"
              min="0"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="Blank = auto-approve"
              className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
            />
          </label>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              Update space
            </button>
          </div>
        </form>
      </section>

      {/* WhatsApp Webhook Adapter + Simulator */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sage-soft text-sage">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-serif text-lg font-bold">WhatsApp webhook (ready to connect)</h2>
            <p className="text-xs text-muted">
              Endpoint: <code className="rounded bg-paper-soft px-1.5 py-0.5 text-brand">POST /api/webhooks/whatsapp</code>{" "}
              — accepts Meta Cloud API payloads or test messages below.
            </p>
          </div>
        </div>

        <form onSubmit={testWhatsAppWebhook} className="grid grid-cols-1 gap-2 sm:grid-cols-[180px_1fr_auto]">
          <input
            value={waPhone}
            onChange={(e) => setWaPhone(e.target.value)}
            placeholder="+919800000001"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <input
            value={waText}
            onChange={(e) => setWaText(e.target.value)}
            placeholder="Simulate WhatsApp message…"
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={waSending}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sage px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {waSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Simulate
          </button>
        </form>

        {waReply && (
          <div className="mt-3 rounded-2xl border border-[#cde0d1] bg-sage-soft p-3.5 text-sm">
            <div className="text-[11px] font-bold text-sage">
              WhatsApp Bot Reply · via {waReply.provider}
            </div>
            <p className="mt-1 text-ink">{waReply.reply}</p>
          </div>
        )}
      </section>

      {/* Demo Profile Switcher */}
      <section className="rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <UserCheck className="h-4.5 w-4.5 text-brand" />
          <h2 className="font-serif text-lg font-bold">Active member profile</h2>
        </div>
        <p className="mb-3 text-xs text-muted">
          Switch profiles to test shared spaces, approvals, and &ldquo;I paid&rdquo; attribution as different people.
        </p>
        <div className="flex flex-wrap gap-2">
          {users.map((u) => {
            const active = u.id === activeUser.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => switchUser(u.email)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                  active
                    ? "border-brand bg-brand text-white"
                    : "border-line bg-paper text-ink hover:border-brand/40"
                }`}
              >
                <UserAvatar name={u.name} color={active ? "#c06c3b" : u.avatarColor} size={22} />
                {u.name}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
