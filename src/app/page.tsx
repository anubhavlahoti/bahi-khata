import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { BrandLogo, MunimAvatar } from "@/components/brand-logo";

export default function LandingPage() {
  return (
    <div id="top" className="min-h-screen bg-paper text-ink">
      {/* Navigation */}
      <header className="border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="rounded-lg focus-visible:outline-2 focus-visible:outline-brand">
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted md:flex">
            <a href="#features" className="transition hover:text-ink">
              Features
            </a>
            <a href="#workflow" className="transition hover:text-ink">
              How it works
            </a>
            <a href="#privacy" className="transition hover:text-ink">
              Local AI
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/app?view=home"
              className="hidden text-sm font-semibold text-muted transition hover:text-ink sm:inline"
            >
              Overview
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark"
            >
              Open बही-खाता
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-14 pt-14 sm:px-8 md:pb-20 md:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              Local-first · Runs on Ollama &amp; SQLite
            </div>
            <h1 className="text-[clamp(38px,5.8vw,66px)] font-extrabold leading-[1.06] tracking-[-0.04em] text-ink">
              Money tracking,{" "}
              <span className="text-brand">one message at a time.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Tell मुनीम जी what you spent, drop a bill photo, or ask where your budget stands.
              Personal and shared spending stay neatly organized on your own machine.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-dark"
              >
                Start chatting with मुनीम जी
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#workflow"
                className="inline-flex items-center rounded-xl border border-line bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:border-ink/25"
              >
                See how it works
              </a>
            </div>
          </div>

          {/* Flat Architectural Product Preview */}
          <div className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-3xl border border-line bg-white shadow-[0_24px_60px_-30px_rgba(20,25,23,0.18)]">
            <div className="flex items-center justify-between border-b border-line bg-paper-soft/70 px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8d3c8]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8d3c8]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8d3c8]" />
              </div>
              <span className="font-mono text-[11px] font-medium text-muted">
                bahi-khata.local / home-expenses
              </span>
              <span className="rounded-md bg-sage-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-sage">
                gemma4:e4b
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-12 md:divide-x md:divide-y-0">
              {/* Left: Live Chat Preview */}
              <div className="p-6 md:col-span-7">
                <div className="mb-5 flex items-center gap-2.5">
                  <MunimAvatar size={34} />
                  <div>
                    <div className="text-sm font-bold leading-tight">मुनीम जी</div>
                    <div className="text-xs text-muted">Home expenses · 2 members</div>
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 text-white">
                      Groceries from BigBasket were ₹2,140
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="max-w-[82%] rounded-2xl rounded-tl-sm border border-line bg-paper px-4 py-2.5">
                      Got it — <span className="font-semibold">Groceries · ₹2,140</span>. Who paid?
                      <div className="mt-2.5 flex gap-2">
                        <span className="rounded-lg border border-brand/25 bg-white px-2.5 py-1 text-xs font-semibold text-brand">
                          I paid
                        </span>
                        <span className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-muted">
                          Riya paid
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 text-white">
                      Riya paid
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-[#c7dfd2] bg-sage-soft px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-sage" />
                        <div>
                          <div className="font-semibold text-ink">BigBasket</div>
                          <div className="text-xs text-muted">Groceries · Split 2 ways</div>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-sage tabular-nums">
                        ₹2,140
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Clean Budget Snapshot */}
              <div className="flex flex-col justify-between bg-paper/55 p-6 md:col-span-5">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
                    <span>December Budget</span>
                    <Wallet className="h-4 w-4 text-brand" />
                  </div>
                  <div className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums">
                    ₹28,249
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    <span className="font-semibold text-sage">₹16,751 left</span> of ₹45,000
                  </div>
                  <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-line">
                    <div className="h-full w-[63%] rounded-full bg-brand" />
                  </div>
                </div>

                <div className="mt-8 space-y-2.5 border-t border-line pt-5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Who owes whom
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
                    <span>
                      <strong>Aarav</strong>{" "}
                      <span className="text-muted">owes</span>{" "}
                      <strong>Riya</strong>
                    </span>
                    <span className="font-mono text-xs font-bold text-accent tabular-nums">
                      ₹1,070
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
                    <span className="text-muted">Last receipt scanned</span>
                    <span className="font-mono text-xs font-semibold text-ink">BigBasket</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Focused Day-One Capabilities */}
        <section id="features" className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <div className="mb-10 max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-brand">
              Built lean for day one
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              Everything you need to actually log every rupee.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-line bg-white p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-brand">
                <MessageSquare className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold">Chat instead of forms</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Type or speak an expense naturally. मुनीम जी extracts amount, category, date, and
                asks one quick follow-up when a detail is missing.
              </p>
            </article>

            <article className="rounded-2xl border border-line bg-white p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Camera className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold">Receipt photos &amp; CSV</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Drop a bill image and local Gemma 4 vision reads merchant, total, and line items
                for review — or batch-import bank CSVs.
              </p>
            </article>

            <article className="rounded-2xl border border-line bg-white p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sage-soft text-sage">
                <Users className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold">Shared spaces &amp; splits</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Keep personal spending, home budgets, and trips separate with automatic split math
                and one-click settle up.
              </p>
            </article>
          </div>
        </section>

        {/* Simple 3-Step Workflow */}
        <section id="workflow" className="border-y border-line bg-white py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div>
                <span className="font-mono text-xs font-bold text-brand">01</span>
                <h3 className="mt-2 text-lg font-bold">Send a quick message</h3>
                <p className="mt-1.5 text-sm text-muted">
                  Write &ldquo;Uber to office ₹340&rdquo;, tap the mic, or attach a receipt. Works
                  on web today and shares the same webhook route for WhatsApp.
                </p>
              </div>
              <div>
                <span className="font-mono text-xs font-bold text-brand">02</span>
                <h3 className="mt-2 text-lg font-bold">Confirm any missing detail</h3>
                <p className="mt-1.5 text-sm text-muted">
                  In shared spaces, मुनीम जी never guesses who paid. Tap a chip to confirm and it
                  splits the bill automatically.
                </p>
              </div>
              <div>
                <span className="font-mono text-xs font-bold text-brand">03</span>
                <h3 className="mt-2 text-lg font-bold">Stay on top of your budget</h3>
                <p className="mt-1.5 text-sm text-muted">
                  Open Overview for what&apos;s left this month, Expenses to search or export CSV,
                  and Spaces to settle up.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Local AI / Privacy Band */}
        <section id="privacy" className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-8 rounded-3xl bg-brand p-8 text-white md:flex-row md:items-center md:p-12">
            <div className="max-w-xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-white/90">
                <Lock className="h-3.5 w-3.5" /> Private by architecture
              </div>
              <h2 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-4xl">
                Your receipts never leave your laptop.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80 sm:text-base">
                बही-खाता runs directly against your local Ollama instance (Gemma 4) and stores every
                transaction in a local SQLite database. Switch models or connect Meta&apos;s
                WhatsApp Cloud API webhook whenever you&apos;re ready.
              </p>
              <div className="mt-5 flex flex-wrap gap-5 text-xs font-semibold text-white/90">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#8ad1b0]" /> Zero external AI keys
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#8ad1b0]" /> WhatsApp webhook ready
                </span>
              </div>
            </div>
            <Link
              href="/app"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-brand transition hover:bg-lavender"
            >
              Open बही-खाता
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 sm:px-8">
          <BrandLogo />
          <p className="text-xs text-muted">बही-खाता · Local-first personal &amp; shared expense tracking</p>
        </div>
      </footer>
    </div>
  );
}
