import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createExpenseWithSplits } from "@/lib/expense-service";
import { getActiveUser } from "@/lib/settings";
import { expensesToCsv } from "@/lib/csv";

const SingleExpenseSchema = z.object({
  spaceId: z.string().min(1),
  title: z.string().min(1).max(100),
  merchant: z.string().max(100).optional().nullable(),
  amountRupees: z.number().positive().max(100000000),
  category: z.string().min(1).max(40).default("Other"),
  paidById: z.string().min(1).optional(),
  expenseDate: z.string().optional(),
  note: z.string().max(400).optional().nullable(),
  source: z.enum(["CHAT", "RECEIPT", "CSV", "MANUAL", "WHATSAPP"]).default("MANUAL"),
  receiptUrl: z.string().optional().nullable(),
  receiptMeta: z.string().optional().nullable(),
  splitUserIds: z.array(z.string()).optional(),
});

const BatchExpenseSchema = z.object({
  batch: z.array(SingleExpenseSchema).min(1).max(200),
});

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const spaceId = sp.get("spaceId");
  const category = sp.get("category");
  const payerId = sp.get("payerId");
  const status = sp.get("status");
  const q = sp.get("q");
  const month = sp.get("month"); // YYYY-MM
  const format = sp.get("format");

  const where: Record<string, unknown> = {};
  if (spaceId) where.spaceId = spaceId;
  if (category && category !== "ALL") where.category = category;
  if (payerId && payerId !== "ALL") where.paidById = payerId;
  if (status && status !== "ALL") where.status = status;
  if (q && q.trim()) {
    where.OR = [
      { title: { contains: q.trim() } },
      { merchant: { contains: q.trim() } },
      { note: { contains: q.trim() } },
      { category: { contains: q.trim() } },
    ];
  }
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split("-").map(Number);
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 1);
    where.expenseDate = { gte: start, lt: end };
  }

  const expenses = await prisma.expense.findMany({
    where,
    include: {
      paidBy: { select: { id: true, name: true, avatarColor: true } },
      createdBy: { select: { id: true, name: true } },
      splits: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
    },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    take: 300,
  });

  if (format === "csv") {
    const csv = expensesToCsv(expenses);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bahi-khata-expenses-${month || "all"}.csv"`,
      },
    });
  }

  return NextResponse.json({ expenses });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const activeUser = await getActiveUser();
    if (!activeUser) {
      return NextResponse.json({ error: "No active user found" }, { status: 400 });
    }

    if (Array.isArray(body?.batch)) {
      const parsedBatch = BatchExpenseSchema.parse(body);
      const created = [];
      for (const item of parsedBatch.batch) {
        const date = item.expenseDate ? new Date(`${item.expenseDate}T12:00:00`) : new Date();
        const exp = await createExpenseWithSplits({
          spaceId: item.spaceId,
          title: item.title.trim(),
          merchant: item.merchant,
          amountMinor: Math.round(item.amountRupees * 100),
          category: item.category,
          paidById: item.paidById || activeUser.id,
          createdById: activeUser.id,
          expenseDate: Number.isNaN(date.getTime()) ? new Date() : date,
          note: item.note,
          source: item.source,
          receiptUrl: item.receiptUrl,
          receiptMeta: item.receiptMeta,
          splitUserIds: item.splitUserIds,
          forceStatus: item.source === "CSV" ? "APPROVED" : undefined,
        });
        created.push(exp);
      }
      return NextResponse.json({ expenses: created, count: created.length }, { status: 201 });
    }

    const parsed = SingleExpenseSchema.parse(body);
    const date = parsed.expenseDate ? new Date(`${parsed.expenseDate}T12:00:00`) : new Date();
    const expense = await createExpenseWithSplits({
      spaceId: parsed.spaceId,
      title: parsed.title.trim(),
      merchant: parsed.merchant,
      amountMinor: Math.round(parsed.amountRupees * 100),
      category: parsed.category,
      paidById: parsed.paidById || activeUser.id,
      createdById: activeUser.id,
      expenseDate: Number.isNaN(date.getTime()) ? new Date() : date,
      note: parsed.note,
      source: parsed.source,
      receiptUrl: parsed.receiptUrl,
      receiptMeta: parsed.receiptMeta,
      splitUserIds: parsed.splitUserIds,
    });

    if (parsed.source === "RECEIPT") {
      await prisma.chatMessage.create({
        data: {
          spaceId: parsed.spaceId,
          role: "ASSISTANT",
          content: `Saved your receipt expense "${expense.title}".`,
          metadata: JSON.stringify({ kind: "expense_created", expenseId: expense.id }),
        },
      });
    }

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid expense data" },
      { status: 400 }
    );
  }
}
