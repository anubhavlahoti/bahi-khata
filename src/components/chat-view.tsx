"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Send,
  Paperclip,
  Mic,
  MicOff,
  Sparkles,
  Check,
  Loader2,
  X,
  ReceiptText,
  FileSpreadsheet,
  MessageCircle,
  Cpu,
} from "lucide-react";
import { MunimAvatar } from "./brand-logo";
import { BRAND } from "@/lib/brand";
import { EXPENSE_CATEGORIES, formatINR, formatShortDate } from "@/lib/constants";
import type {
  ChatMessageDTO,
  ExpenseDTO,
  OllamaStatusDTO,
  ParsedCsvRowDTO,
  ReceiptExtractionDTO,
  SpaceDTO,
  UserDTO,
} from "./types";

interface ChatViewProps {
  space: SpaceDTO;
  activeUser: UserDTO;
  ollama: OllamaStatusDTO | null;
  onExpenseChanged: () => void;
  onOpenExpense: (expense: ExpenseDTO) => void;
}

interface PendingReceiptState {
  fileName: string;
  receiptUrl: string;
  provider: string;
  usedFallback: boolean;
  merchant: string;
  title: string;
  totalRupees: string;
  date: string;
  category: string;
  paidById: string;
  notes: string;
  items: Array<{ name: string; amountRupees?: number | null }>;
  confidence: string;
}

interface PendingCsvState {
  fileName: string;
  rows: Array<ParsedCsvRowDTO & { selected: boolean }>;
  paidById: string;
}

const SUGGESTIONS = [
  "Dinner was ₹1,250",
  "BigBasket groceries ₹890, I paid",
  "How much is left in our budget?",
  "Who paid the most this month?",
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function ChatView({
  space,
  activeUser,
  ollama,
  onExpenseChanged,
  onOpenExpense,
}: ChatViewProps) {
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [linkedExpenses, setLinkedExpenses] = useState<Record<string, ExpenseDTO>>({});
  const [pendingDraft, setPendingDraft] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pendingReceipt, setPendingReceipt] = useState<PendingReceiptState | null>(null);
  const [pendingCsv, setPendingCsv] = useState<PendingCsvState | null>(null);
  const [savingImport, setSavingImport] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const loadChat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chat?spaceId=${encodeURIComponent(space.id)}`);
      const data = await res.json();
      setMessages(data.messages ?? []);
      setLinkedExpenses(data.linkedExpenses ?? {});
      setPendingDraft(data.pendingDraft ?? null);
    } finally {
      setLoading(false);
    }
  }, [space.id]);

  useEffect(() => {
    setPendingReceipt(null);
    setPendingCsv(null);
    loadChat();
  }, [loadChat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending, pendingReceipt]);

  async function sendMessage(textOverride?: string, channel: "web" | "voice" = "web") {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!textOverride) setInput("");
    setSending(true);
    setVoiceError(null);

    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        role: "USER",
        content: text,
        user: { id: activeUser.id, name: activeUser.name, avatarColor: activeUser.avatarColor },
        metadata: { channel },
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: space.id, text, channel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send message");

      if (data.createdExpense) {
        const exp = data.createdExpense as ExpenseDTO;
        setLinkedExpenses((prev) => ({ ...prev, [exp.id]: exp }));
        onExpenseChanged();
      }
      setPendingDraft(data.pendingDraft ?? null);
      setMessages((prev) => [
        ...prev.map((m) => (m.id === tempId ? { ...m, id: data.userMessageId || m.id } : m)),
        data.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "ASSISTANT",
          content: err instanceof Error ? err.message : "Something went wrong — please try again.",
          metadata: { kind: "text" },
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function discardDraft() {
    await fetch(`/api/chat?spaceId=${encodeURIComponent(space.id)}`, { method: "DELETE" });
    setPendingDraft(null);
  }

  async function handleFile(file: File) {
    setUploading(true);
    setVoiceError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/receipts/extract", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not read file");

      if (data.kind === "csv") {
        setPendingCsv({
          fileName: data.fileName,
          rows: (data.rows as ParsedCsvRowDTO[]).map((r) => ({ ...r, selected: true })),
          paidById: activeUser.id,
        });
      } else {
        const ext = data.extraction as ReceiptExtractionDTO;
        setPendingReceipt({
          fileName: data.fileName,
          receiptUrl: data.receiptUrl,
          provider: data.provider,
          usedFallback: Boolean(data.usedFallback),
          merchant: ext.merchant ?? "",
          title: ext.title || ext.merchant || "Receipt expense",
          totalRupees: ext.totalRupees != null ? String(ext.totalRupees) : "",
          date: ext.date || new Date().toISOString().slice(0, 10),
          category: ext.category || "Other",
          paidById: activeUser.id,
          notes: ext.notes || "",
          items: ext.items ?? [],
          confidence: ext.confidence || "medium",
        });
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function confirmReceipt() {
    if (!pendingReceipt) return;
    const total = parseFloat(pendingReceipt.totalRupees);
    if (Number.isNaN(total) || total <= 0) {
      setVoiceError("Please enter a valid total amount before saving the receipt.");
      return;
    }
    setSavingImport(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: space.id,
          title: pendingReceipt.title.trim() || pendingReceipt.merchant.trim() || "Receipt expense",
          merchant: pendingReceipt.merchant.trim() || null,
          amountRupees: total,
          category: pendingReceipt.category,
          paidById: pendingReceipt.paidById,
          expenseDate: pendingReceipt.date,
          note: pendingReceipt.notes.trim() || null,
          source: "RECEIPT",
          receiptUrl: pendingReceipt.receiptUrl,
          receiptMeta: JSON.stringify({ items: pendingReceipt.items }),
        }),
      });
      if (!res.ok) throw new Error("Could not save receipt expense");
      setPendingReceipt(null);
      await loadChat();
      onExpenseChanged();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Could not save receipt");
    } finally {
      setSavingImport(false);
    }
  }

  async function confirmCsvImport() {
    if (!pendingCsv) return;
    const selected = pendingCsv.rows.filter((r) => r.selected);
    if (selected.length === 0) return;
    setSavingImport(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch: selected.map((r) => ({
            spaceId: space.id,
            title: r.title,
            merchant: r.merchant,
            amountRupees: r.amountRupees,
            category: r.category,
            paidById: pendingCsv.paidById,
            expenseDate: r.date,
            note: r.note,
            source: "CSV",
          })),
        }),
      });
      if (!res.ok) throw new Error("CSV import failed");
      setPendingCsv(null);
      await loadChat();
      onExpenseChanged();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "CSV import failed");
    } finally {
      setSavingImport(false);
    }
  }

  function toggleVoice() {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError("Voice input isn't supported in this browser. Try Chrome or Safari.");
      return;
    }
    const rec = new SR();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (ev) => {
      let transcript = "";
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0]?.transcript ?? "";
      }
      setInput(transcript.trim());
    };
    rec.onerror = (ev) => {
      setVoiceError(`Voice error: ${ev.error}`);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  const lastMessageId = messages[messages.length - 1]?.id;

  return (
    <div
      className={`relative flex h-[calc(100vh-146px)] min-h-[520px] flex-col overflow-hidden rounded-2xl border bg-paper transition md:h-[calc(100vh-100px)] ${
        dragActive ? "border-brand ring-4 ring-brand/15" : "border-line"
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFile(f);
      }}
    >
      {/* Chat header */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <MunimAvatar size={36} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <strong className="text-sm font-bold">{BRAND.chatName}</strong>
              <span className="truncate rounded-full bg-lavender px-2 py-0.5 text-[11px] font-semibold text-brand">
                {space.name}
              </span>
            </div>
            <p className="truncate text-xs text-muted">
              {ollama?.online
                ? `Connected to ${ollama.activeModel} · Vision & chat ready`
                : "Offline fallback parser active — start Ollama for Gemma 4"}
            </p>
          </div>
        </div>
        <div className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold text-muted sm:inline-flex">
          <Cpu className="h-3.5 w-3.5 text-brand" />
          {ollama?.online ? ollama.activeModel : "Local parser"}
        </div>
      </div>

      {/* Drop overlay */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-brand/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-brand bg-white px-6 py-4 text-center shadow-lg">
            <ReceiptText className="mx-auto h-7 w-7 text-brand" />
            <p className="mt-1.5 text-sm font-bold text-brand">Drop receipt image, PDF, or CSV</p>
          </div>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand" /> Loading conversation…
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-3">
            {messages.map((msg) => {
              const isUser = msg.role === "USER";
              const linked =
                typeof msg.metadata?.expenseId === "string"
                  ? linkedExpenses[msg.metadata.expenseId]
                  : undefined;
              const isFollowUpLatest =
                !isUser &&
                msg.id === lastMessageId &&
                Array.isArray(msg.metadata?.choices) &&
                msg.metadata.choices.length > 0;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[78%] ${
                      isUser
                        ? "rounded-br-sm bg-brand text-white"
                        : "rounded-bl-sm border border-line bg-white text-ink"
                    }`}
                  >
                    <div className={`mb-0.5 flex items-center gap-1.5 text-[11px] font-bold ${isUser ? "text-white/75" : "text-muted"}`}>
                      <span>{isUser ? msg.user?.name || "You" : BRAND.chatName}</span>
                      {msg.metadata?.channel === "whatsapp" && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sage-soft px-1.5 py-0.5 text-[10px] font-bold text-sage">
                          <MessageCircle className="h-2.5 w-2.5" /> WhatsApp
                        </span>
                      )}
                      {msg.metadata?.channel === "voice" && (
                        <span className="rounded bg-lavender px-1.5 py-0.5 text-[10px] font-bold text-brand">
                          Voice
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {/* Linked Expense Result Card */}
                    {linked && (
                      <button
                        type="button"
                        onClick={() => onOpenExpense(linked)}
                        className="mt-2.5 flex w-full min-w-[230px] items-center justify-between gap-4 rounded-xl border border-[#cde0d1] bg-sage-soft px-3.5 py-2.5 text-left transition hover:brightness-[0.98]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-ink">{linked.title}</div>
                          <div className="text-xs text-muted">
                            {linked.category} · {linked.paidBy.name} paid
                            {linked.status === "PENDING" ? " · Pending approval" : ""}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-sm font-bold text-sage">
                            {formatINR(linked.amountMinor)}
                          </div>
                          <div className="text-[10px] font-medium text-muted">
                            {formatShortDate(linked.expenseDate)}
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Provider tag */}
                    {!isUser && msg.metadata?.provider && (
                      <div className="mt-1.5 text-[10px] font-medium text-muted/80">
                        via {msg.metadata.provider}
                      </div>
                    )}
                  </div>

                  {/* Quick reply chips for follow-up questions */}
                  {isFollowUpLatest && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(msg.metadata.choices as string[]).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          disabled={sending}
                          onClick={() => sendMessage(choice)}
                          className="rounded-full border border-brand/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-brand shadow-xs transition hover:bg-brand hover:text-white disabled:opacity-50"
                        >
                          {choice}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => sendMessage("cancel")}
                        className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Receipt review card inline */}
            {pendingReceipt && (
              <div className="rounded-2xl border border-[#c4d3ca] bg-white p-4 shadow-md">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-lavender text-brand">
                      <ReceiptText className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold">Review receipt details</h3>
                      <p className="text-[11px] text-muted">
                        Extracted via {pendingReceipt.provider} · confidence: {pendingReceipt.confidence}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setPendingReceipt(null)}
                    className="rounded-lg p-1 text-muted hover:bg-lavender"
                    aria-label="Dismiss receipt"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {pendingReceipt.notes && (
                  <p className="mb-3 rounded-xl bg-[#fdf6e7] px-3 py-2 text-xs text-[#8b5d22]">
                    {pendingReceipt.notes}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-muted">Merchant</span>
                    <input
                      value={pendingReceipt.merchant}
                      onChange={(e) => setPendingReceipt({ ...pendingReceipt, merchant: e.target.value })}
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-muted">Total (₹)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={pendingReceipt.totalRupees}
                      onChange={(e) => setPendingReceipt({ ...pendingReceipt, totalRupees: e.target.value })}
                      placeholder="Enter total"
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm font-bold outline-none focus:border-brand"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-muted">Date</span>
                    <input
                      type="date"
                      value={pendingReceipt.date}
                      onChange={(e) => setPendingReceipt({ ...pendingReceipt, date: e.target.value })}
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-muted">Category</span>
                    <select
                      value={pendingReceipt.category}
                      onChange={(e) => setPendingReceipt({ ...pendingReceipt, category: e.target.value })}
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-semibold text-muted">Who paid?</span>
                    <select
                      value={pendingReceipt.paidById}
                      onChange={(e) => setPendingReceipt({ ...pendingReceipt, paidById: e.target.value })}
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand"
                    >
                      {space.members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.user.name} {m.userId === activeUser.id ? "(You)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {pendingReceipt.items.length > 0 && (
                  <div className="mt-3 rounded-xl bg-paper-soft p-2.5 text-xs">
                    <div className="mb-1 font-semibold text-muted">Line items found</div>
                    <ul className="space-y-1">
                      {pendingReceipt.items.slice(0, 5).map((item, idx) => (
                        <li key={idx} className="flex justify-between">
                          <span>{item.name}</span>
                          {item.amountRupees != null && (
                            <span className="font-semibold">₹{item.amountRupees}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingReceipt(null)}
                    className="rounded-xl border border-line px-3.5 py-2 text-xs font-semibold text-muted hover:bg-lavender"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={savingImport}
                    onClick={confirmReceipt}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
                  >
                    {savingImport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    Save to {space.name}
                  </button>
                </div>
              </div>
            )}

            {/* CSV Import preview */}
            {pendingCsv && (
              <div className="rounded-2xl border border-[#c4d3ca] bg-white p-4 shadow-md">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sage-soft text-sage">
                      <FileSpreadsheet className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold">Import CSV: {pendingCsv.fileName}</h3>
                      <p className="text-[11px] text-muted">
                        {pendingCsv.rows.filter((r) => r.selected).length} of {pendingCsv.rows.length} rows selected
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setPendingCsv(null)}
                    className="rounded-lg p-1 text-muted hover:bg-lavender"
                    aria-label="Dismiss CSV"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mb-3 max-h-56 overflow-y-auto rounded-xl border border-line">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-paper-soft text-muted">
                      <tr>
                        <th className="p-2 w-8"></th>
                        <th className="p-2">Date</th>
                        <th className="p-2">Title</th>
                        <th className="p-2">Category</th>
                        <th className="p-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {pendingCsv.rows.map((r, i) => (
                        <tr key={i} className="hover:bg-paper">
                          <td className="p-2">
                            <input
                              type="checkbox"
                              checked={r.selected}
                              onChange={() =>
                                setPendingCsv({
                                  ...pendingCsv,
                                  rows: pendingCsv.rows.map((row, idx) =>
                                    idx === i ? { ...row, selected: !row.selected } : row
                                  ),
                                })
                              }
                            />
                          </td>
                          <td className="p-2 whitespace-nowrap text-muted">{r.date}</td>
                          <td className="p-2 font-medium">{r.title}</td>
                          <td className="p-2 text-muted">{r.category}</td>
                          <td className="p-2 text-right font-semibold">₹{r.amountRupees.toFixed(0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={pendingCsv.paidById}
                    onChange={(e) => setPendingCsv({ ...pendingCsv, paidById: e.target.value })}
                    className="rounded-xl border border-line bg-paper px-3 py-1.5 text-xs outline-none"
                  >
                    {space.members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        Paid by {m.user.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingImport || pendingCsv.rows.every((r) => !r.selected)}
                    onClick={confirmCsvImport}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
                  >
                    {savingImport && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Import selected
                  </button>
                </div>
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-2 self-start rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-2.5 text-xs font-medium text-muted">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-brand" />
                {BRAND.chatName} is thinking…
              </div>
            )}
            {uploading && (
              <div className="flex items-center gap-2 self-start rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-2.5 text-xs font-medium text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                Reading your receipt with local vision AI…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Pending draft bar */}
      {pendingDraft && (
        <div className="flex items-center justify-between gap-2 border-t border-[#e8d7b2] bg-[#fdf6e7] px-4 py-2 text-xs text-[#8b5d22]">
          <span className="truncate font-medium">
            Draft in progress: {String(pendingDraft.title || "Expense")}{" "}
            {pendingDraft.amountRupees ? `· ₹${pendingDraft.amountRupees}` : ""}
          </span>
          <button onClick={discardDraft} className="shrink-0 font-bold hover:underline">
            Discard
          </button>
        </div>
      )}

      {/* Suggestion pills */}
      <div className="flex gap-2 overflow-x-auto border-t border-line bg-white/80 px-4 py-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={sending}
            onClick={() => sendMessage(s)}
            className="shrink-0 rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-muted transition hover:border-brand/40 hover:bg-lavender hover:text-brand"
          >
            {s}
          </button>
        ))}
      </div>

      {voiceError && (
        <div className="border-t border-[#f2cfd5] bg-[#fcebed] px-4 py-1.5 text-xs font-medium text-[#b54759]">
          {voiceError}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(undefined, listening ? "voice" : "web");
        }}
        className="flex items-center gap-2 border-t border-line bg-white p-3 sm:px-4"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf,.pdf,.csv,.tsv,.tab"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-muted transition hover:bg-lavender hover:text-brand"
          title="Attach receipt image, PDF, or CSV"
          aria-label="Attach receipt or CSV"
        >
          <Paperclip className="h-4.5 w-4.5" />
        </button>

        <button
          type="button"
          onClick={toggleVoice}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
            listening
              ? "animate-pulse border-[#b54759] bg-[#fcebed] text-[#b54759]"
              : "border-line text-muted hover:bg-lavender hover:text-brand"
          }`}
          title={listening ? "Stop voice input" : "Speak an expense"}
          aria-label="Toggle voice input"
        >
          {listening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
        </button>

        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            listening
              ? "Listening… speak your expense"
              : `Message ${BRAND.chatName} — e.g. "Uber was ₹420"`
          }
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
        />

        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
