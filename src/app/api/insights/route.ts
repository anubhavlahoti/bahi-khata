import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { monthKey, monthLabel, CATEGORY_COLORS } from "@/lib/constants";
import { generateInsightsNarrative } from "@/lib/llm";

export async function GET(req: NextRequest) {
  const spaceId = req.nextUrl.searchParams.get("spaceId");
  const withAi = req.nextUrl.searchParams.get("ai") === "1";
  if (!spaceId) {
    return NextResponse.json({ error: "spaceId required" }, { status: 400 });
  }

  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    include: {
      expenses: {
        where: { status: { not: "REJECTED" } },
        include: { paidBy: { select: { id: true, name: true, avatarColor: true } } },
        orderBy: { expenseDate: "asc" },
      },
    },
  });

  if (!space) {
    return NextResponse.json({ error: "Space not found" }, { status: 404 });
  }

  const now = new Date();
  const currentKey = monthKey(now);
  const currentMonthExps = space.expenses.filter((e) => monthKey(e.expenseDate) === currentKey);
  const monthSpentMinor = currentMonthExps.reduce((s, e) => s + e.amountMinor, 0);

  // Category breakdown (current month)
  const catMap = new Map<string, number>();
  for (const e of currentMonthExps) {
    catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amountMinor);
  }
  const byCategory = Array.from(catMap.entries())
    .map(([category, amountMinor]) => ({
      category,
      amountMinor,
      amountRupees: Math.round(amountMinor / 100),
      percent: monthSpentMinor > 0 ? Math.round((amountMinor / monthSpentMinor) * 100) : 0,
      color: CATEGORY_COLORS[category] ?? "#7d798f",
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  // Payer breakdown (current month)
  const payerMap = new Map<string, { name: string; color: string; amountMinor: number }>();
  for (const e of currentMonthExps) {
    const cur = payerMap.get(e.paidById) ?? {
      name: e.paidBy.name,
      color: e.paidBy.avatarColor,
      amountMinor: 0,
    };
    cur.amountMinor += e.amountMinor;
    payerMap.set(e.paidById, cur);
  }
  const byPayer = Array.from(payerMap.values())
    .map((p) => ({
      name: p.name,
      color: p.color,
      amountMinor: p.amountMinor,
      amountRupees: Math.round(p.amountMinor / 100),
      percent: monthSpentMinor > 0 ? Math.round((p.amountMinor / monthSpentMinor) * 100) : 0,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  // Monthly trend (last 4 months including current)
  const monthMap = new Map<string, number>();
  for (let i = 3; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthMap.set(monthKey(d), 0);
  }
  for (const e of space.expenses) {
    const k = monthKey(e.expenseDate);
    if (monthMap.has(k)) {
      monthMap.set(k, (monthMap.get(k) ?? 0) + e.amountMinor);
    }
  }
  const monthlyTrend = Array.from(monthMap.entries()).map(([key, minor]) => ({
    month: monthLabel(key),
    key,
    spentRupees: Math.round(minor / 100),
    budgetRupees: Math.round(space.monthlyBudgetMinor / 100),
  }));

  // Daily spend velocity for current month
  const daysElapsed = Math.max(now.getDate(), 1);
  const dailyAvgMinor = Math.round(monthSpentMinor / daysElapsed);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projectedMinor = dailyAvgMinor * daysInMonth;

  const pendingCount = space.expenses.filter((e) => e.status === "PENDING").length;

  let narrative: { summary: string; provider: string } | null = null;
  if (withAi) {
    narrative = await generateInsightsNarrative({
      spaceName: space.name,
      monthSpentMinor,
      budgetMinor: space.monthlyBudgetMinor,
      topCategories: byCategory.slice(0, 4),
      memberPaid: byPayer,
      pendingCount,
    });
  }

  return NextResponse.json({
    monthSpentMinor,
    budgetMinor: space.monthlyBudgetMinor,
    expenseCount: currentMonthExps.length,
    dailyAvgMinor,
    projectedMinor,
    pendingCount,
    byCategory,
    byPayer,
    monthlyTrend,
    narrative,
  });
}
