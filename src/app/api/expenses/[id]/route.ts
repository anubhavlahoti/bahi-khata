import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/settings";
import { formatINR } from "@/lib/constants";
import { normalizeCategory } from "@/lib/llm";

const PatchExpenseSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  merchant: z.string().max(100).nullable().optional(),
  amountRupees: z.number().positive().max(100000000).optional(),
  category: z.string().min(1).max(40).optional(),
  paidById: z.string().min(1).optional(),
  expenseDate: z.string().optional(),
  note: z.string().max(400).nullable().optional(),
  status: z.enum(["APPROVED", "PENDING", "REJECTED"]).optional(),
  approvedNote: z.string().max(200).nullable().optional(),
});

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/expenses/[id]">) {
  const { id } = await ctx.params;
  const expense = await prisma.expense.findUnique({
    where: { id },
    include: {
      paidBy: { select: { id: true, name: true, avatarColor: true } },
      createdBy: { select: { id: true, name: true } },
      splits: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
    },
  });
  if (!expense) {
    return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  }
  return NextResponse.json({ expense });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/expenses/[id]">) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const parsed = PatchExpenseSchema.parse(body);
    const activeUser = await getActiveUser();

    const existing = await prisma.expense.findUnique({
      where: { id },
      include: { splits: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (parsed.title !== undefined) data.title = parsed.title.trim();
    if (parsed.merchant !== undefined) data.merchant = parsed.merchant?.trim() || null;
    if (parsed.category !== undefined) data.category = normalizeCategory(parsed.category);
    if (parsed.paidById !== undefined) data.paidById = parsed.paidById;
    if (parsed.note !== undefined) data.note = parsed.note?.trim() || null;
    if (parsed.approvedNote !== undefined) data.approvedNote = parsed.approvedNote?.trim() || null;
    if (parsed.status !== undefined) data.status = parsed.status;
    if (parsed.expenseDate !== undefined) {
      const d = new Date(`${parsed.expenseDate}T12:00:00`);
      if (!Number.isNaN(d.getTime())) data.expenseDate = d;
    }

    if (parsed.amountRupees !== undefined) {
      const newMinor = Math.round(parsed.amountRupees * 100);
      data.amountMinor = newMinor;
      // Re-balance existing equal splits
      if (existing.splits.length > 0) {
        const base = Math.floor(newMinor / existing.splits.length);
        const rem = newMinor - base * existing.splits.length;
        for (let i = 0; i < existing.splits.length; i++) {
          await prisma.expenseSplit.update({
            where: { id: existing.splits[i].id },
            data: { amountMinor: base + (i < rem ? 1 : 0) },
          });
        }
      }
    }

    const updated = await prisma.expense.update({
      where: { id },
      data,
      include: {
        paidBy: { select: { id: true, name: true, avatarColor: true } },
        splits: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
      },
    });

    const actType =
      parsed.status === "APPROVED"
        ? "APPROVED"
        : parsed.status === "REJECTED"
          ? "REJECTED"
          : "EXPENSE_UPDATED";
    const summary =
      parsed.status === "APPROVED"
        ? `${activeUser?.name ?? "Someone"} approved ${updated.title} (${formatINR(updated.amountMinor)})`
        : parsed.status === "REJECTED"
          ? `${activeUser?.name ?? "Someone"} rejected ${updated.title} (${formatINR(updated.amountMinor)})`
          : `${activeUser?.name ?? "Someone"} updated ${updated.title} (${formatINR(updated.amountMinor)})`;

    await prisma.activityLog.create({
      data: {
        spaceId: existing.spaceId,
        actorId: activeUser?.id ?? null,
        type: actType,
        summary,
        expenseId: id,
      },
    });

    return NextResponse.json({ expense: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update expense" },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/expenses/[id]">) {
  const { id } = await ctx.params;
  const activeUser = await getActiveUser();
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  }
  await prisma.expense.delete({ where: { id } });
  await prisma.activityLog.create({
    data: {
      spaceId: existing.spaceId,
      actorId: activeUser?.id ?? null,
      type: "EXPENSE_DELETED",
      summary: `${activeUser?.name ?? "Someone"} removed ${existing.title} (${formatINR(existing.amountMinor)})`,
    },
  });
  return NextResponse.json({ ok: true });
}
