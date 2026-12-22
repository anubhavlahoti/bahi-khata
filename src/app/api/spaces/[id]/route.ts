import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { computeSpaceBalances } from "@/lib/balances";
import { getActiveUser } from "@/lib/settings";

const UpdateSpaceSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  description: z.string().max(200).nullable().optional(),
  monthlyBudgetRupees: z.number().positive().max(10000000).optional(),
  requireApprovalAboveRupees: z.number().nonnegative().nullable().optional(),
});

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/spaces/[id]">) {
  const { id } = await ctx.params;
  const space = await prisma.space.findUnique({
    where: { id },
    include: {
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, avatarColor: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
      expenses: {
        include: {
          paidBy: { select: { id: true, name: true, avatarColor: true } },
          splits: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
        },
        orderBy: { expenseDate: "desc" },
      },
      contributions: {
        include: { user: { select: { id: true, name: true, avatarColor: true } } },
        orderBy: { contributedAt: "desc" },
      },
      activities: {
        include: { actor: { select: { id: true, name: true, avatarColor: true } } },
        orderBy: { createdAt: "desc" },
        take: 40,
      },
    },
  });

  if (!space) {
    return NextResponse.json({ error: "Space not found" }, { status: 404 });
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthExpenses = space.expenses.filter(
    (e) => e.expenseDate >= monthStart && e.status !== "REJECTED"
  );
  const monthSpentMinor = monthExpenses.reduce((sum, e) => sum + e.amountMinor, 0);
  const pendingExpenses = space.expenses.filter((e) => e.status === "PENDING");
  const poolTotalMinor = space.contributions.reduce((sum, c) => sum + c.amountMinor, 0);

  const categoryTotalsMap = new Map<string, number>();
  for (const e of monthExpenses) {
    categoryTotalsMap.set(e.category, (categoryTotalsMap.get(e.category) ?? 0) + e.amountMinor);
  }
  const topCategories = Array.from(categoryTotalsMap.entries())
    .map(([category, amountMinor]) => ({
      category,
      amountMinor,
      percent: monthSpentMinor > 0 ? Math.round((amountMinor / monthSpentMinor) * 100) : 0,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  const { memberBalances, transfers } = computeSpaceBalances(
    space.members.map((m) => m.user),
    space.expenses.map((e) => ({
      id: e.id,
      amountMinor: e.amountMinor,
      paidById: e.paidById,
      status: e.status,
      splits: e.splits,
    }))
  );

  return NextResponse.json({
    space: {
      id: space.id,
      name: space.name,
      description: space.description,
      type: space.type,
      currency: space.currency,
      monthlyBudgetMinor: space.monthlyBudgetMinor,
      icon: space.icon,
      color: space.color,
      inviteCode: space.inviteCode,
      requireApprovalAboveMinor: space.requireApprovalAboveMinor,
      members: space.members,
    },
    overview: {
      monthSpentMinor,
      remainingMinor: space.monthlyBudgetMinor - monthSpentMinor,
      percentUsed:
        space.monthlyBudgetMinor > 0
          ? Math.round((monthSpentMinor / space.monthlyBudgetMinor) * 100)
          : 0,
      pendingCount: pendingExpenses.length,
      poolTotalMinor,
      topCategories,
      recentExpenses: space.expenses.slice(0, 6),
    },
    balances: { memberBalances, transfers },
    contributions: space.contributions,
    activities: space.activities,
  });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/spaces/[id]">) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const parsed = UpdateSpaceSchema.parse(body);
    const activeUser = await getActiveUser();

    const data: Record<string, unknown> = {};
    if (parsed.name !== undefined) data.name = parsed.name.trim();
    if (parsed.description !== undefined) data.description = parsed.description?.trim() || null;
    if (parsed.monthlyBudgetRupees !== undefined) {
      data.monthlyBudgetMinor = Math.round(parsed.monthlyBudgetRupees * 100);
    }
    if (parsed.requireApprovalAboveRupees !== undefined) {
      data.requireApprovalAboveMinor =
        parsed.requireApprovalAboveRupees && parsed.requireApprovalAboveRupees > 0
          ? Math.round(parsed.requireApprovalAboveRupees * 100)
          : null;
    }

    const updated = await prisma.space.update({ where: { id }, data });
    if (activeUser) {
      await prisma.activityLog.create({
        data: {
          spaceId: id,
          actorId: activeUser.id,
          type: "SPACE_UPDATED",
          summary: `${activeUser.name} updated space settings for "${updated.name}"`,
        },
      });
    }
    return NextResponse.json({ space: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update space" },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/spaces/[id]">) {
  const { id } = await ctx.params;
  const count = await prisma.space.count();
  if (count <= 1) {
    return NextResponse.json({ error: "Cannot delete your only remaining space" }, { status: 400 });
  }
  await prisma.space.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
