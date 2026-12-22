"use client";

import { useState } from "react";
import { ArrowRight, ArrowLeft, Plus, Trash2, Loader2, Users, User } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { SPACE_TYPES } from "@/lib/constants";

interface OnboardingWizardProps {
  onComplete: (primarySpaceId: string) => void;
  onSkip?: () => void;
  isResetMode?: boolean;
  onCancelReset?: () => void;
}

interface DraftMember {
  name: string;
  phone: string;
}

export function OnboardingWizard({
  onComplete,
  onSkip,
  isResetMode = false,
  onCancelReset,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: User details
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Step 2: Space & family
  const [spaceName, setSpaceName] = useState("Home expenses");
  const [spaceType, setSpaceType] = useState("FAMILY");
  const [monthlyBudget, setMonthlyBudget] = useState("40000");
  const [familyMembers, setFamilyMembers] = useState<DraftMember[]>([
    { name: "", phone: "" },
  ]);
  const [includePersonalSpace, setIncludePersonalSpace] = useState(true);
  const [personalBudget, setPersonalBudget] = useState("15000");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addMemberRow() {
    setFamilyMembers((prev) => [...prev, { name: "", phone: "" }]);
  }

  function removeMemberRow(idx: number) {
    setFamilyMembers((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateMember(idx: number, field: "name" | "phone", value: string) {
    setFamilyMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
  }

  function goToStep2(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    setError(null);
    setStep(2);
  }

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    const cleanedMembers = familyMembers
      .filter((m) => m.name.trim().length > 0)
      .map((m) => ({
        name: m.name.trim(),
        phone: m.phone.trim() || null,
      }));

    if (!spaceName.trim()) {
      setError("Please give your main space a name.");
      return;
    }
    const budgetVal = parseFloat(monthlyBudget);
    if (Number.isNaN(budgetVal) || budgetVal <= 0) {
      setError("Please enter a valid monthly budget.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: {
            name: name.trim(),
            phone: phone.trim() || null,
            email: email.trim() || null,
          },
          space: {
            name: spaceName.trim(),
            type: cleanedMembers.length === 0 ? "PERSONAL" : spaceType,
            monthlyBudgetRupees: budgetVal,
          },
          familyMembers: cleanedMembers,
          includePersonalSpace: cleanedMembers.length > 0 && includePersonalSpace,
          personalBudgetRupees: parseFloat(personalBudget) || 15000,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not complete setup");
      onComplete(json.primarySpaceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo />
          <span className="font-mono text-xs font-semibold text-muted">
            Step {step} of 2
          </span>
        </div>

        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_18px_45px_-28px_rgba(20,25,23,0.2)]">
          {/* Progress bar */}
          <div className="h-1 w-full bg-paper-soft">
            <div
              className="h-full bg-brand transition-all duration-300"
              style={{ width: step === 1 ? "50%" : "100%" }}
            />
          </div>

          {step === 1 ? (
            <form onSubmit={goToStep2} className="space-y-5 p-6 sm:p-8">
              <div>
                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-brand">
                  <User className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-ink">
                  {isResetMode ? "Start fresh with your details" : "Welcome to बही-खाता"}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  Put your name and number so मुनीम जी knows who is spending.
                  {isResetMode && " Saving setup will replace the current data."}
                </p>
              </div>

              <div className="space-y-3.5">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-ink">
                    Your name <span className="text-accent">*</span>
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan"
                    autoFocus
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-ink">
                    WhatsApp / phone number{" "}
                    <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    type="tel"
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-ink">
                    Email <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    type="email"
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </label>
              </div>

              {error && (
                <p className="rounded-xl bg-[#fcebed] px-3.5 py-2 text-xs font-medium text-[#b54759]">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {isResetMode && onCancelReset ? (
                  <button
                    type="button"
                    onClick={onCancelReset}
                    className="text-sm font-semibold text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                ) : onSkip ? (
                  <button
                    type="button"
                    onClick={onSkip}
                    className="text-xs font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
                  >
                    Explore sample data first
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
                >
                  Next: Family &amp; budget
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleFinish} className="space-y-5 p-6 sm:p-8">
              <div>
                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-brand">
                  <Users className="h-5 w-5" />
                </div>
                <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-ink">
                  Your space &amp; family
                </h1>
                <p className="mt-1 text-sm text-muted">
                  Add anyone you share expenses with (you can always add or remove people later).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-semibold text-ink">Space name</span>
                  <input
                    value={spaceName}
                    onChange={(e) => setSpaceName(e.target.value)}
                    placeholder="e.g. Home expenses"
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    required
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-ink">Budget (₹/mo)</span>
                  <input
                    type="number"
                    min="100"
                    value={monthlyBudget}
                    onChange={(e) => setMonthlyBudget(e.target.value)}
                    className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                    required
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-ink">Space type</span>
                <select
                  value={spaceType}
                  onChange={(e) => setSpaceType(e.target.value)}
                  className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                >
                  {SPACE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* Family members list */}
              <div className="space-y-2.5 rounded-2xl border border-line bg-paper/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">Family / household members</span>
                  <button
                    type="button"
                    onClick={addMemberRow}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-brand border border-line hover:bg-lavender"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add person
                  </button>
                </div>

                {familyMembers.length === 0 ? (
                  <p className="py-2 text-xs text-muted">
                    Tracking solo for now — click &ldquo;Add person&rdquo; anytime to share expenses.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {familyMembers.map((m, idx) => (
                      <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                        <input
                          value={m.name}
                          onChange={(e) => updateMember(idx, "name", e.target.value)}
                          placeholder="Name (e.g. Mom, Priya)"
                          className="rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                        />
                        <input
                          value={m.phone}
                          onChange={(e) => updateMember(idx, "phone", e.target.value)}
                          placeholder="Phone (optional)"
                          className="rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                        />
                        <button
                          type="button"
                          onClick={() => removeMemberRow(idx)}
                          className="rounded-xl p-2 text-muted transition hover:bg-[#fcebed] hover:text-[#b54759]"
                          aria-label="Remove member"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional personal space */}
              {familyMembers.some((m) => m.name.trim().length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={includePersonalSpace}
                      onChange={(e) => setIncludePersonalSpace(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#0f4c3a]"
                    />
                    <span className="font-medium">Also create a private &ldquo;My spending&rdquo; space</span>
                  </label>
                  {includePersonalSpace && (
                    <input
                      type="number"
                      min="100"
                      value={personalBudget}
                      onChange={(e) => setPersonalBudget(e.target.value)}
                      className="w-28 rounded-lg border border-line bg-paper px-2.5 py-1 font-mono text-xs outline-none focus:border-brand"
                      aria-label="Personal monthly budget"
                    />
                  )}
                </div>
              )}

              {error && (
                <p className="rounded-xl bg-[#fcebed] px-3.5 py-2 text-xs font-medium text-[#b54759]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-muted hover:text-ink"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Start tracking
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
