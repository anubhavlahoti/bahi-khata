import { z } from "zod";
import { EXPENSE_CATEGORIES, formatINR } from "./constants";
import { getRuntimeSettings } from "./settings";

export interface OllamaModelInfo {
  name: string;
  size: number;
  modifiedAt: string;
  parameterSize?: string;
  family?: string;
}

export interface OllamaStatus {
  online: boolean;
  baseUrl: string;
  activeModel: string;
  models: OllamaModelInfo[];
  error?: string;
  latencyMs?: number;
}

export interface DraftExpense {
  title?: string | null;
  merchant?: string | null;
  amountRupees?: number | null;
  category?: string | null;
  paidByName?: string | null;
  expenseDate?: string | null; // ISO YYYY-MM-DD
  note?: string | null;
  splitAll?: boolean | null;
  splitNames?: string[] | null;
}

export const AssistantTurnSchema = z.object({
  intent: z.enum(["log_expense", "query_spending", "cancel_draft", "general_chat"]),
  expense: z
    .object({
      title: z.string().nullable().optional(),
      merchant: z.string().nullable().optional(),
      amountRupees: z.number().nullable().optional(),
      category: z.string().nullable().optional(),
      paidByName: z.string().nullable().optional(),
      expenseDate: z.string().nullable().optional(),
      note: z.string().nullable().optional(),
      splitAll: z.boolean().nullable().optional(),
      splitNames: z.array(z.string()).nullable().optional(),
    })
    .nullable()
    .optional(),
  reply: z.string(),
});

export type AssistantTurn = z.infer<typeof AssistantTurnSchema>;

export const ReceiptExtractionSchema = z.object({
  merchant: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  totalRupees: z.number().nullable().optional(),
  date: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  taxRupees: z.number().nullable().optional(),
  items: z
    .array(
      z.object({
        name: z.string(),
        amountRupees: z.number().nullable().optional(),
      })
    )
    .optional()
    .default([]),
  notes: z.string().nullable().optional(),
  confidence: z.enum(["high", "medium", "low"]).optional().default("medium"),
});

export type ReceiptExtraction = z.infer<typeof ReceiptExtractionSchema>;

export async function checkOllamaStatus(overrideBaseUrl?: string): Promise<OllamaStatus> {
  const settings = await getRuntimeSettings();
  const baseUrl = (overrideBaseUrl || settings.ollamaBaseUrl).replace(/\/+$/, "");
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        online: false,
        baseUrl,
        activeModel: settings.ollamaModel,
        models: [],
        error: `Ollama returned HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      models?: Array<{
        name: string;
        size: number;
        modified_at: string;
        details?: { parameter_size?: string; family?: string };
      }>;
    };
    const models: OllamaModelInfo[] = (data.models ?? []).map((m) => ({
      name: m.name,
      size: m.size,
      modifiedAt: m.modified_at,
      parameterSize: m.details?.parameter_size,
      family: m.details?.family,
    }));
    const activeModel = models.some((m) => m.name === settings.ollamaModel)
      ? settings.ollamaModel
      : models[0]?.name || settings.ollamaModel;

    return {
      online: true,
      baseUrl,
      activeModel,
      models,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      online: false,
      baseUrl,
      activeModel: settings.ollamaModel,
      models: [],
      error: err instanceof Error ? err.message : "Could not reach Ollama server",
    };
  }
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) {
      try {
        return JSON.parse(fence[1].trim());
      } catch {
        // continue
      }
    }
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw new Error("Model output did not contain valid JSON");
  }
}

async function resolveAvailableModel(baseUrl: string, preferred: string): Promise<string> {
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return preferred;
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const names = (data.models ?? []).map((m) => m.name);
    if (names.length === 0) return preferred;
    if (names.includes(preferred)) return preferred;
    return names[0];
  } catch {
    return preferred;
  }
}

async function ollamaChat(params: {
  messages: Array<{ role: string; content: string; images?: string[] }>;
  jsonMode?: boolean;
  temperature?: number;
  timeoutMs?: number;
}): Promise<{ content: string; model: string }> {
  const settings = await getRuntimeSettings();
  const baseUrl = settings.ollamaBaseUrl;
  const model = await resolveAvailableModel(baseUrl, settings.ollamaModel);

  const body: Record<string, unknown> = {
    model,
    messages: params.messages,
    stream: false,
    think: false, // Gemma 4 defaults to thinking=true; disabling gives snappy structured responses
    options: {
      temperature: params.temperature ?? 0.15,
    },
  };
  if (params.jsonMode) {
    body.format = "json";
  }

  let res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(params.timeoutMs ?? 60000),
  });

  // Fallback for Ollama versions/models that don't accept `think`
  if (!res.ok && res.status === 400) {
    delete body.think;
    res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(params.timeoutMs ?? 60000),
    });
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Ollama error ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { message?: { content?: string }; model?: string };
  const content = data.message?.content ?? "";
  return { content, model: data.model || model };
}

export function normalizeCategory(raw?: string | null): string {
  if (!raw) return "Other";
  const lower = raw.toLowerCase().trim();
  const exact = EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  if (/grocer|veg|vegetable|milk|fruit|bigbasket|blinkit|zepto|dmart|instamart|kirana/.test(lower))
    return "Groceries";
  if (/din|food|lunch|dinner|breakfast|cafe|coffee|restaurant|swiggy|zomato|snack|tea|biryani/.test(lower))
    return "Dining";
  if (/uber|ola|rapido|auto|cab|taxi|metro|train|bus|commute|ride|toll|parking/.test(lower))
    return "Transport";
  if (/rent|emi|lease|maintenance|society/.test(lower)) return "Rent & Bills";
  if (/electric|power|bescom|water|gas|cylinder|wifi|internet|broadband|recharge|bill|phone/.test(lower))
    return "Utilities";
  if (/shop|amazon|flipkart|myntra|shoe|cloth|shirt|gadget|electronics/.test(lower)) return "Shopping";
  if (/health|med|pharmacy|apollo|doctor|clinic|hospital|gym|fitness/.test(lower)) return "Health";
  if (/movie|concert|netflix|game|event|kayak|water sport|party|club|fun|entertain/.test(lower))
    return "Entertainment";
  if (/flight|hotel|airbnb|villa|trip|goa|travel|booking|resort|scooter/.test(lower)) return "Travel";
  if (/subscrip|spotify|icloud|youtube|prime|saas/.test(lower)) return "Subscriptions";
  if (/fuel|petrol|diesel|cng|ev/.test(lower)) return "Fuel";
  if (/course|book|school|tuition|exam|edu/.test(lower)) return "Education";
  if (/clean|maid|plumber|purifier|urban|repair|furniture|home|household/.test(lower)) return "Household";
  return "Other";
}

function guessCategoryFromText(text: string): string {
  return normalizeCategory(text);
}

/** Deterministic fallback used ONLY when Ollama is unreachable or returns malformed output */
export function fallbackParseMessage(params: {
  text: string;
  members: string[];
  currentUserName: string;
  existingDraft: DraftExpense | null;
}): AssistantTurn {
  const raw = params.text.trim();
  const lower = raw.toLowerCase();

  if (/^(cancel|nevermind|never mind|forget it|stop|reset|discard)\b/.test(lower)) {
    return {
      intent: "cancel_draft",
      expense: null,
      reply: "No problem, I cleared that draft. Tell me whenever you want to log another expense.",
    };
  }

  // Spending query detection
  if (
    params.existingDraft == null &&
    /\b(how much|total|spent|spending|budget|left|remaining|summary|who paid|report|balance|owe)\b/.test(lower) &&
    !/\b(paid|bought|spent\s*[₹rs.]?\s*\d+)\b/.test(lower)
  ) {
    return {
      intent: "query_spending",
      expense: null,
      reply: "",
    };
  }

  // Extract amount in rupees
  const amtMatch = raw.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) || raw.match(/\b([\d,]+(?:\.\d{1,2})?)\b/);
  let amountRupees: number | null = null;
  if (amtMatch?.[1]) {
    const parsed = parseFloat(amtMatch[1].replace(/,/g, ""));
    if (!Number.isNaN(parsed) && parsed > 0 && parsed < 100000000) {
      amountRupees = parsed;
    }
  }

  // Extract payer
  let paidByName: string | null = null;
  if (/\b(i paid|me paid|paid by me|i spent|i bought|from my|on my)\b/.test(lower) || lower === "me" || lower === "i") {
    paidByName = params.currentUserName;
  } else {
    for (const m of params.members) {
      const escaped = m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\s+paid\\b|\\bpaid\\s+by\\s+${escaped}\\b|^${escaped}$`, "i").test(raw)) {
        paidByName = m;
        break;
      }
    }
    if (!paidByName) {
      for (const m of params.members) {
        const escaped = m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`\\b${escaped}\\b`, "i").test(raw)) {
          paidByName = m;
          break;
        }
      }
    }
  }

  // Extract relative date
  const today = new Date();
  let expenseDate: string | null = null;
  if (/\byesterday\b/.test(lower)) {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    expenseDate = d.toISOString().slice(0, 10);
  } else if (/\btoday\b/.test(lower)) {
    expenseDate = today.toISOString().slice(0, 10);
  }

  // Clean title if not merely replying with payer name
  const isJustPayerReply =
    params.existingDraft != null &&
    amountRupees == null &&
    paidByName != null &&
    raw.split(/\s+/).length <= 6;

  let title: string | null = null;
  if (!isJustPayerReply) {
    title = raw
      .replace(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?/gi, "")
      .replace(/\b(i paid|paid by me|add it to.*|please|log|spent|was|for|yesterday|today)\b/gi, " ")
      .replace(/\b\d[\d,]*(?:\.\d{1,2})?\b/g, "")
      .replace(/[.,!?]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (title.length > 0) {
      title = title.charAt(0).toUpperCase() + title.slice(1, 60);
    } else {
      title = null;
    }
  }

  if (params.existingDraft || amountRupees != null || /\b(paid|bought|spent|ordered|dinner|lunch|uber|coffee|bill|grocer)\b/.test(lower)) {
    const category = title ? guessCategoryFromText(raw) : params.existingDraft?.category ?? null;
    return {
      intent: "log_expense",
      expense: {
        title,
        merchant: null,
        amountRupees,
        category,
        paidByName,
        expenseDate,
        note: null,
        splitAll: /\b(split|everyone|all|together|shared)\b/.test(lower) ? true : null,
        splitNames: null,
      },
      reply: "",
    };
  }

  return {
    intent: "general_chat",
    expense: null,
    reply:
      "Tell me what you spent (for example, \"Dinner was ₹1,850\" or \"Riya paid ₹684 for Uber\"), upload a receipt photo, or ask how much is left in your budget.",
  };
}

export interface ParseConversationInput {
  text: string;
  spaceName: string;
  spaceType: string;
  members: string[];
  currentUserName: string;
  existingDraft: DraftExpense | null;
  missingFields: string[];
  recentHistory: Array<{ role: string; content: string }>;
  spendingContextSummary: string;
}

export async function analyzeChatTurn(input: ParseConversationInput): Promise<{
  turn: AssistantTurn;
  provider: string;
  usedFallback: boolean;
}> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const systemPrompt = [
    `You are मुनीम जी (Munim Ji), a concise, warm, and practical AI expense tracking assistant inside बही-खाता (works like WhatsApp expense tracking).`,
    `Active Space: "${input.spaceName}" (type: ${input.spaceType}).`,
    `Space members: ${input.members.join(", ")}.`,
    `Current speaker (the user sending this message): "${input.currentUserName}".`,
    `Today's date: ${todayIso}. Currency: INR (₹).`,
    `Available categories: ${EXPENSE_CATEGORIES.join(", ")}.`,
    input.existingDraft
      ? `PENDING DRAFT awaiting more details: ${JSON.stringify(input.existingDraft)}. Missing: ${input.missingFields.join(", ")}.`
      : `No pending draft right now.`,
    `LIVE SPACE SNAPSHOT:\n${input.spendingContextSummary}`,
    ``,
    `Return ONLY a valid JSON object matching this exact structure:`,
    `{`,
    `  "intent": "log_expense" | "query_spending" | "cancel_draft" | "general_chat",`,
    `  "expense": {`,
    `    "title": string | null,`,
    `    "merchant": string | null,`,
    `    "amountRupees": number | null,`,
    `    "category": string | null,`,
    `    "paidByName": string | null,`,
    `    "expenseDate": "YYYY-MM-DD" | null,`,
    `    "note": string | null,`,
    `    "splitAll": boolean | null,`,
    `    "splitNames": string[] | null`,
    `  } | null,`,
    `  "reply": string`,
    `}`,
    ``,
    `Rules:`,
    `- If the user mentions buying/paying/spending money OR answers a follow-up question for the PENDING DRAFT (like "I paid" or "Riya" or "₹450"), set intent="log_expense".`,
    `- If the user says "I paid" / "me" / "myself" in the LATEST message, set paidByName to "${input.currentUserName}".`,
    `- Only set paidByName if the user's LATEST message explicitly names who paid (e.g. "I paid", "Riya paid", "paid by Kabir"). NEVER default paidByName to "${input.currentUserName}" if the user did not say who paid in a shared space.`,
    `- Do NOT re-extract old already-saved expenses from earlier conversation turns; extract ONLY from the latest user message (and PENDING DRAFT if present).`,
    `- For a PERSONAL space with only 1 member, you may leave paidByName null (the app will auto-assign it).`,
    `- For amountRupees, return a plain number in rupees (e.g. 1850 for "₹1,850"). Never convert to paise.`,
    `- Keep "title" short and natural (e.g., "Dinner", "Uber to airport", "BigBasket groceries").`,
    `- If the user asks about budget, totals, category spend, who paid most, or balances, set intent="query_spending" and write a concise, accurate, friendly answer in "reply" using LIVE SPACE SNAPSHOT figures in ₹ format.`,
    `- If the user cancels the pending draft ("cancel", "nevermind", "discard"), set intent="cancel_draft".`,
    `- Keep "reply" concise (1-2 sentences), warm, and never robotic.`,
  ].join("\n");

  const messages: Array<{ role: string; content: string }> = [{ role: "system", content: systemPrompt }];
  for (const h of input.recentHistory.slice(-6)) {
    messages.push({ role: h.role === "USER" ? "user" : "assistant", content: h.content });
  }
  messages.push({ role: "user", content: input.text });

  try {
    const { content, model } = await ollamaChat({
      messages,
      jsonMode: true,
      temperature: 0.1,
      timeoutMs: 45000,
    });
    const parsedJson = extractJsonObject(content);
    const validated = AssistantTurnSchema.parse(parsedJson);
    if (validated.expense?.category) {
      validated.expense.category = normalizeCategory(validated.expense.category);
    }
    return {
      turn: validated,
      provider: `ollama:${model}`,
      usedFallback: false,
    };
  } catch (err) {
    console.warn("Ollama chat fallback triggered:", err instanceof Error ? err.message : err);
    return {
      turn: fallbackParseMessage({
        text: input.text,
        members: input.members,
        currentUserName: input.currentUserName,
        existingDraft: input.existingDraft,
      }),
      provider: "local-parser",
      usedFallback: true,
    };
  }
}

export async function extractReceiptFromImage(params: {
  imageBase64: string;
  mimeType: string;
  fileName: string;
}): Promise<{ data: ReceiptExtraction; provider: string; usedFallback: boolean }> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const prompt = [
    `Extract the expense receipt details from this image and respond with ONLY a JSON object.`,
    `Today's date is ${todayIso}. Currency is INR (₹) unless clearly stated otherwise.`,
    `Categories to choose from: ${EXPENSE_CATEGORIES.join(", ")}.`,
    `Return exact JSON format:`,
    `{`,
    `  "merchant": string | null,`,
    `  "title": string | null,`,
    `  "totalRupees": number | null,`,
    `  "date": "YYYY-MM-DD" | null,`,
    `  "category": string | null,`,
    `  "taxRupees": number | null,`,
    `  "items": [{ "name": string, "amountRupees": number | null }],`,
    `  "notes": string | null,`,
    `  "confidence": "high" | "medium" | "low"`,
    `}`,
    `Pick the grand/final payable total (not subtotal). Return null for fields you cannot read clearly.`,
  ].join("\n");

  const cleanBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/, "");

  try {
    const { content, model } = await ollamaChat({
      messages: [{ role: "user", content: prompt, images: [cleanBase64] }],
      jsonMode: true,
      temperature: 0.05,
      timeoutMs: 90000,
    });
    const parsedJson = extractJsonObject(content);
    const validated = ReceiptExtractionSchema.parse(parsedJson);
    validated.category = normalizeCategory(validated.category || validated.merchant || validated.title);
    if (!validated.title && validated.merchant) {
      validated.title = validated.merchant;
    }
    return {
      data: validated,
      provider: `ollama:${model}`,
      usedFallback: false,
    };
  } catch (err) {
    console.warn("Ollama vision receipt fallback:", err instanceof Error ? err.message : err);
    return {
      data: {
        merchant: params.fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        title: "Receipt expense",
        totalRupees: null,
        date: todayIso,
        category: "Other",
        taxRupees: null,
        items: [],
        notes: "Local vision model was unavailable — please review and enter the total manually.",
        confidence: "low",
      },
      provider: "manual-review",
      usedFallback: true,
    };
  }
}

export async function generateInsightsNarrative(params: {
  spaceName: string;
  monthSpentMinor: number;
  budgetMinor: number;
  topCategories: Array<{ category: string; amountMinor: number; percent: number }>;
  memberPaid: Array<{ name: string; amountMinor: number }>;
  pendingCount: number;
}): Promise<{ summary: string; provider: string }> {
  const remaining = params.budgetMinor - params.monthSpentMinor;
  const pct = params.budgetMinor > 0 ? Math.round((params.monthSpentMinor / params.budgetMinor) * 100) : 0;

  const facts = [
    `Space: ${params.spaceName}`,
    `This month spent: ${formatINR(params.monthSpentMinor)} (${pct}% of ${formatINR(params.budgetMinor)} budget)`,
    remaining >= 0 ? `Remaining: ${formatINR(remaining)}` : `Over budget by: ${formatINR(Math.abs(remaining))}`,
    `Top categories: ${params.topCategories.map((c) => `${c.category} ${formatINR(c.amountMinor)} (${c.percent}%)`).join(", ") || "None"}`,
    `Who paid: ${params.memberPaid.map((m) => `${m.name} ${formatINR(m.amountMinor)}`).join(", ") || "None"}`,
    `Pending approvals: ${params.pendingCount}`,
  ].join("\n");

  try {
    const { content, model } = await ollamaChat({
      messages: [
        {
          role: "system",
          content:
            "You are मुनीम जी (Munim Ji), a concise personal finance assistant inside बही-खाता. Write a clear 3-bullet summary (under 80 words total) of the user's spending with one practical tip. Use ₹ formatting. Plain text only.",
        },
        { role: "user", content: facts },
      ],
      jsonMode: false,
      temperature: 0.3,
      timeoutMs: 35000,
    });
    return { summary: content.trim(), provider: `ollama:${model}` };
  } catch {
    const top = params.topCategories[0];
    const fallback = [
      `• You've used ${pct}% of your ${formatINR(params.budgetMinor)} budget (${remaining >= 0 ? `${formatINR(remaining)} left` : `${formatINR(Math.abs(remaining))} over`}).`,
      top
        ? `• ${top.category} leads spending at ${formatINR(top.amountMinor)} (${top.percent}% of total).`
        : `• No categorized expenses logged yet this month.`,
      params.pendingCount > 0
        ? `• ${params.pendingCount} expense${params.pendingCount > 1 ? "s are" : " is"} waiting in Approvals.`
        : `• All logged expenses are approved and up to date.`,
    ].join("\n");
    return { summary: fallback, provider: "local-summary" };
  }
}
