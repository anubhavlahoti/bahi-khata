import { prisma } from "./prisma";
import { analyzeChatTurn, type DraftExpense, normalizeCategory } from "./llm";
import { formatINR } from "./constants";
import { computeSpaceBalances } from "./balances";

export interface IncomingChatResult {
  userMessageId: string;
  assistantMessage: {
    id: string;
    role: string;
    content: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  };
  createdExpense: Record<string, unknown> | null;
  pendingDraft: DraftExpense | null;
  provider: string;
  usedFallback: boolean;
}

export async function createExpenseWithSplits(params: {
  spaceId: string;
  title: string;
  merchant?: string | null;
  amountMinor: number;
  category: string;
  paidById: string;
  createdById: string;
  expenseDate?: Date;
  note?: string | null;
  source?: string;
  receiptUrl?: string | null;
  receiptMeta?: string | null;
  splitUserIds?: string[];
  forceStatus?: "APPROVED" | "PENDING";
}) {
  const space = await prisma.space.findUniqueOrThrow({
    where: { id: params.spaceId },
    include: { members: true },
  });

  const needsApproval =
    params.forceStatus === "PENDING" ||
    (params.forceStatus !== "APPROVED" &&
      space.requireApprovalAboveMinor != null &&
      params.amountMinor >= space.requireApprovalAboveMinor &&
      space.members.length > 1);

  const status = needsApproval ? "PENDING" : "APPROVED";

  const memberIds =
    params.splitUserIds && params.splitUserIds.length > 0
      ? params.splitUserIds
      : space.members.map((m) => m.userId);

  const uniqueSplitIds = Array.from(new Set(memberIds));
  const base = Math.floor(params.amountMinor / uniqueSplitIds.length);
  const rem = params.amountMinor - base * uniqueSplitIds.length;

  const expense = await prisma.expense.create({
    data: {
      spaceId: params.spaceId,
      title: params.title,
      merchant: params.merchant ?? null,
      amountMinor: params.amountMinor,
      currency: space.currency,
      category: normalizeCategory(params.category),
      note: params.note ?? null,
      expenseDate: params.expenseDate ?? new Date(),
      paidById: params.paidById,
      createdById: params.createdById,
      status,
      source: params.source ?? "CHAT",
      receiptUrl: params.receiptUrl ?? null,
      receiptMeta: params.receiptMeta ?? null,
      splits: {
        create: uniqueSplitIds.map((uid, idx) => ({
          userId: uid,
          amountMinor: base + (idx < rem ? 1 : 0),
          settled: uid === params.paidById,
        })),
      },
    },
    include: {
      paidBy: { select: { id: true, name: true, avatarColor: true } },
      splits: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
    },
  });

  const creator = await prisma.user.findUnique({ where: { id: params.createdById } });
  const sourceLabel =
    params.source === "RECEIPT"
      ? "via receipt"
      : params.source === "WHATSAPP"
        ? "via WhatsApp"
        : params.source === "CSV"
          ? "via CSV import"
          : params.source === "MANUAL"
            ? ""
            : "via chat";

  await prisma.activityLog.create({
    data: {
      spaceId: params.spaceId,
      actorId: params.createdById,
      type: "EXPENSE_ADDED",
      summary: `${creator?.name ?? "Someone"} added ${expense.title} (${formatINR(expense.amountMinor)})${sourceLabel ? ` ${sourceLabel}` : ""}${status === "PENDING" ? " — awaiting approval" : ""}`,
      expenseId: expense.id,
    },
  });

  return expense;
}

async function buildSpendingContextSummary(spaceId: string): Promise<string> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    include: {
      members: { include: { user: true } },
      expenses: {
        where: { expenseDate: { gte: monthStart }, status: { not: "REJECTED" } },
        include: { paidBy: true, splits: true },
        orderBy: { expenseDate: "desc" },
      },
    },
  });
  if (!space) return "No space data.";

  const totalMinor = space.expenses.reduce((s, e) => s + e.amountMinor, 0);
  const remaining = space.monthlyBudgetMinor - totalMinor;
  const catTotals = new Map<string, number>();
  const paidTotals = new Map<string, number>();
  for (const e of space.expenses) {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amountMinor);
    paidTotals.set(e.paidBy.name, (paidTotals.get(e.paidBy.name) ?? 0) + e.amountMinor);
  }
  const cats = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([c, v]) => `${c}: ${formatINR(v)}`)
    .join(", ");
  const payers = Array.from(paidTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([n, v]) => `${n}: ${formatINR(v)}`)
    .join(", ");
  const pendingCount = space.expenses.filter((e) => e.status === "PENDING").length;

  const { transfers } = computeSpaceBalances(
    space.members.map((m) => m.user),
    space.expenses.map((e) => ({
      id: e.id,
      amountMinor: e.amountMinor,
      paidById: e.paidById,
      status: e.status,
      splits: e.splits,
    }))
  );
  const balanceLine =
    transfers.length > 0
      ? transfers.map((t) => `${t.fromName} owes ${t.toName} ${formatINR(t.amountMinor)}`).join("; ")
      : "All settled up.";

  return [
    `Monthly budget: ${formatINR(space.monthlyBudgetMinor)}`,
    `Spent this month: ${formatINR(totalMinor)} (${remaining >= 0 ? `${formatINR(remaining)} left` : `${formatINR(Math.abs(remaining))} over budget`})`,
    `Pending approvals: ${pendingCount}`,
    `By category: ${cats || "None yet"}`,
    `By payer: ${payers || "None yet"}`,
    `Balances: ${balanceLine}`,
    `Recent: ${space.expenses.slice(0, 5).map((e) => `${e.title} ${formatINR(e.amountMinor)} (${e.paidBy.name})`).join("; ") || "None"}`,
  ].join("\n");
}

function matchMemberByName(
  members: Array<{ user: { id: string; name: string } }>,
  candidate: string | null | undefined,
  currentUserId: string
): { id: string; name: string } | null {
  if (!candidate) return null;
  const norm = candidate.trim().toLowerCase();
  if (norm === "me" || norm === "i" || norm === "myself" || norm === "you") {
    const self = members.find((m) => m.user.id === currentUserId);
    return self ? { id: self.user.id, name: self.user.name } : null;
  }
  const exact = members.find((m) => m.user.name.toLowerCase() === norm);
  if (exact) return { id: exact.user.id, name: exact.user.name };
  const partial = members.find((m) => m.user.name.toLowerCase().includes(norm) || norm.includes(m.user.name.toLowerCase()));
  return partial ? { id: partial.user.id, name: partial.user.name } : null;
}

function messageMentionsPayer(text: string, memberNames: string[]): boolean {
  const lower = text.toLowerCase().trim();
  if (
    /\b(i paid|i bought|i spent|i ordered|paid by me|on me|from my|by me|myself)\b/.test(lower) ||
    /^(me|i|myself|i did|mine)$/.test(lower)
  ) {
    return true;
  }
  for (const name of memberNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(text)) {
      return true;
    }
  }
  return false;
}

/** Shared conversational expense processor used by both /api/chat and /api/webhooks/whatsapp */
export async function processIncomingMessage(params: {
  spaceId: string;
  userId: string;
  text: string;
  channel?: "web" | "whatsapp" | "voice";
}): Promise<IncomingChatResult> {
  const space = await prisma.space.findUniqueOrThrow({
    where: { id: params.spaceId },
    include: { members: { include: { user: true } } },
  });

  const currentMember = space.members.find((m) => m.userId === params.userId)?.user ?? space.members[0]?.user;
  const currentUserName = currentMember?.name ?? "You";
  const currentUserId = currentMember?.id ?? params.userId;

  // Save incoming user message
  const userMsg = await prisma.chatMessage.create({
    data: {
      spaceId: params.spaceId,
      userId: currentUserId,
      role: "USER",
      content: params.text.trim(),
      metadata: JSON.stringify({ channel: params.channel ?? "web" }),
    },
  });

  // Load pending draft + recent chat history
  const [draftRow, historyRows, spendingSummary] = await Promise.all([
    prisma.pendingDraft.findUnique({
      where: { spaceId_userId: { spaceId: params.spaceId, userId: currentUserId } },
    }),
    prisma.chatMessage.findMany({
      where: { spaceId: params.spaceId },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    buildSpendingContextSummary(params.spaceId),
  ]);

  const existingDraft: DraftExpense | null = draftRow ? JSON.parse(draftRow.dataJson) : null;
  const existingMissing: string[] = draftRow ? JSON.parse(draftRow.missingFieldsJson) : [];

  const analysis = await analyzeChatTurn({
    text: params.text,
    spaceName: space.name,
    spaceType: space.type,
    members: space.members.map((m) => m.user.name),
    currentUserName,
    existingDraft,
    missingFields: existingMissing,
    recentHistory: historyRows
      .slice(1) // exclude just-inserted user message
      .reverse()
      .map((m) => ({ role: m.role, content: m.content })),
    spendingContextSummary: spendingSummary,
  });

  const { turn, provider, usedFallback } = analysis;

  // 1. Cancel draft
  if (turn.intent === "cancel_draft") {
    if (draftRow) {
      await prisma.pendingDraft.delete({ where: { id: draftRow.id } });
    }
    const assistantMsg = await prisma.chatMessage.create({
      data: {
        spaceId: params.spaceId,
        role: "ASSISTANT",
        content: turn.reply || "Got it — I discarded that draft.",
        metadata: JSON.stringify({ kind: "text", provider, usedFallback }),
      },
    });
    return {
      userMessageId: userMsg.id,
      assistantMessage: {
        id: assistantMsg.id,
        role: assistantMsg.role,
        content: assistantMsg.content,
        metadata: { kind: "text", provider, usedFallback },
        createdAt: assistantMsg.createdAt.toISOString(),
      },
      createdExpense: null,
      pendingDraft: null,
      provider,
      usedFallback,
    };
  }

  // 2. Query spending
  if (turn.intent === "query_spending") {
    const answer = turn.reply.trim() || `Here's where ${space.name} stands:\n${spendingSummary}`;
    const assistantMsg = await prisma.chatMessage.create({
      data: {
        spaceId: params.spaceId,
        role: "ASSISTANT",
        content: answer,
        metadata: JSON.stringify({ kind: "insight_answer", provider, usedFallback }),
      },
    });
    return {
      userMessageId: userMsg.id,
      assistantMessage: {
        id: assistantMsg.id,
        role: assistantMsg.role,
        content: assistantMsg.content,
        metadata: { kind: "insight_answer", provider, usedFallback },
        createdAt: assistantMsg.createdAt.toISOString(),
      },
      createdExpense: null,
      pendingDraft: existingDraft,
      provider,
      usedFallback,
    };
  }

  // 3. Log expense (with multi-turn merging!)
  if (turn.intent === "log_expense" && (turn.expense || existingDraft)) {
    const incoming = turn.expense ?? {};
    // Guard: in shared spaces, never let the LLM silently guess the payer when the message didn't mention one
    const memberNames = space.members.map((m) => m.user.name);
    const explicitlyMentionedPayer = messageMentionsPayer(params.text, memberNames);
    const resolvedPaidByName = explicitlyMentionedPayer
      ? incoming.paidByName || existingDraft?.paidByName || null
      : existingDraft?.paidByName || null;

    const merged: DraftExpense = {
      title: incoming.title || existingDraft?.title || incoming.merchant || existingDraft?.merchant || null,
      merchant: incoming.merchant || existingDraft?.merchant || null,
      amountRupees: incoming.amountRupees ?? existingDraft?.amountRupees ?? null,
      category:
        incoming.category && incoming.category !== "Other"
          ? normalizeCategory(incoming.category)
          : existingDraft?.category || (incoming.title ? normalizeCategory(incoming.title) : "Other"),
      paidByName: space.members.length > 1 ? resolvedPaidByName : incoming.paidByName || existingDraft?.paidByName || null,
      expenseDate: incoming.expenseDate || existingDraft?.expenseDate || new Date().toISOString().slice(0, 10),
      note: incoming.note || existingDraft?.note || null,
      splitAll: incoming.splitAll ?? existingDraft?.splitAll ?? true,
      splitNames: incoming.splitNames ?? existingDraft?.splitNames ?? null,
    };

    const matchedPayer = matchMemberByName(space.members, merged.paidByName, currentUserId);
    let finalPayer = matchedPayer;

    // Personal space auto-assigns payer
    if (!finalPayer && space.members.length === 1) {
      finalPayer = { id: space.members[0].user.id, name: space.members[0].user.name };
      merged.paidByName = finalPayer.name;
    }

    const missing: string[] = [];
    if (!merged.amountRupees || merged.amountRupees <= 0) missing.push("amount");
    if (!finalPayer && space.members.length > 1) missing.push("paidBy");
    if (!merged.title) missing.push("title");

    if (missing.length > 0) {
      await prisma.pendingDraft.upsert({
        where: { spaceId_userId: { spaceId: params.spaceId, userId: currentUserId } },
        update: { dataJson: JSON.stringify(merged), missingFieldsJson: JSON.stringify(missing) },
        create: {
          spaceId: params.spaceId,
          userId: currentUserId,
          dataJson: JSON.stringify(merged),
          missingFieldsJson: JSON.stringify(missing),
        },
      });

      let question = "";
      let choices: string[] = [];

      if (missing.includes("amount")) {
        question = `How much was ${merged.title ? merged.title.toLowerCase() : "that expense"}?`;
        choices = ["₹250", "₹500", "₹1,200"];
      } else if (missing.includes("paidBy")) {
        question = `Got it — ${merged.title || "Expense"} for ${formatINR(Math.round((merged.amountRupees ?? 0) * 100))} under ${merged.category}. Who paid for it?`;
        choices = space.members.map((m) =>
          m.user.id === currentUserId ? "I paid" : `${m.user.name} paid`
        );
      } else {
        question = `What was the ${formatINR(Math.round((merged.amountRupees ?? 0) * 100))} expense for?`;
        choices = ["Groceries", "Dinner", "Cab / Uber"];
      }

      const meta = {
        kind: "follow_up",
        draft: merged,
        missing,
        choices,
        provider,
        usedFallback,
      };
      const assistantMsg = await prisma.chatMessage.create({
        data: {
          spaceId: params.spaceId,
          role: "ASSISTANT",
          content: question,
          metadata: JSON.stringify(meta),
        },
      });
      return {
        userMessageId: userMsg.id,
        assistantMessage: {
          id: assistantMsg.id,
          role: assistantMsg.role,
          content: assistantMsg.content,
          metadata: meta,
          createdAt: assistantMsg.createdAt.toISOString(),
        },
        createdExpense: null,
        pendingDraft: merged,
        provider,
        usedFallback,
      };
    }

    // All fields present → save expense!
    if (draftRow) {
      await prisma.pendingDraft.delete({ where: { id: draftRow.id } });
    }

    const amountMinor = Math.round((merged.amountRupees ?? 0) * 100);
    let splitUserIds = space.members.map((m) => m.userId);
    if (merged.splitNames && merged.splitNames.length > 0 && !merged.splitAll) {
      const matchedSplits = merged.splitNames
        .map((n) => matchMemberByName(space.members, n, currentUserId)?.id)
        .filter((id): id is string => Boolean(id));
      if (matchedSplits.length > 0) splitUserIds = matchedSplits;
    }

    const expenseDate = merged.expenseDate ? new Date(`${merged.expenseDate}T12:00:00`) : new Date();
    const created = await createExpenseWithSplits({
      spaceId: params.spaceId,
      title: merged.title || merged.merchant || "Expense",
      merchant: merged.merchant,
      amountMinor,
      category: merged.category || "Other",
      paidById: finalPayer!.id,
      createdById: currentUserId,
      expenseDate: Number.isNaN(expenseDate.getTime()) ? new Date() : expenseDate,
      note: merged.note,
      source: params.channel === "whatsapp" ? "WHATSAPP" : "CHAT",
      splitUserIds,
    });

    const confirmationText =
      created.status === "PENDING"
        ? `Added to ${space.name} — sent to Approvals since it exceeds your threshold.`
        : space.members.length > 1
          ? `Added to ${space.name} and split ${splitUserIds.length === space.members.length ? "equally across everyone" : `among ${splitUserIds.length} members`}.`
          : `Added to ${space.name}.`;

    const meta = {
      kind: "expense_created",
      expenseId: created.id,
      provider,
      usedFallback,
    };

    const assistantMsg = await prisma.chatMessage.create({
      data: {
        spaceId: params.spaceId,
        role: "ASSISTANT",
        content: confirmationText,
        metadata: JSON.stringify(meta),
      },
    });

    return {
      userMessageId: userMsg.id,
      assistantMessage: {
        id: assistantMsg.id,
        role: assistantMsg.role,
        content: assistantMsg.content,
        metadata: meta,
        createdAt: assistantMsg.createdAt.toISOString(),
      },
      createdExpense: created as unknown as Record<string, unknown>,
      pendingDraft: null,
      provider,
      usedFallback,
    };
  }

  // 4. General chat
  const meta = { kind: "text", provider, usedFallback };
  const assistantMsg = await prisma.chatMessage.create({
    data: {
      spaceId: params.spaceId,
      role: "ASSISTANT",
      content:
        turn.reply ||
        `Tell me what you spent (e.g., "Dinner was ₹1,850"), attach a receipt photo, or ask how much is left in ${space.name}.`,
      metadata: JSON.stringify(meta),
    },
  });

  return {
    userMessageId: userMsg.id,
    assistantMessage: {
      id: assistantMsg.id,
      role: assistantMsg.role,
      content: assistantMsg.content,
      metadata: meta,
      createdAt: assistantMsg.createdAt.toISOString(),
    },
    createdExpense: null,
    pendingDraft: existingDraft,
    provider,
    usedFallback,
  };
}
