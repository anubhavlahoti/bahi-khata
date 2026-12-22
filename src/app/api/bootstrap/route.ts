import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkOllamaStatus } from "@/lib/llm";
import { getActiveUser, getRuntimeSettings } from "@/lib/settings";

export async function GET() {
  const [settings, activeUser, users, spaces, ollama, onboardingFlag] = await Promise.all([
    getRuntimeSettings(),
    getActiveUser(),
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.space.findMany({
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, phone: true, avatarColor: true } },
          },
          orderBy: { joinedAt: "asc" },
        },
        expenses: {
          where: { status: { not: "REJECTED" } },
          select: { amountMinor: true, expenseDate: true, status: true },
        },
        contributions: { select: { amountMinor: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    checkOllamaStatus(),
    prisma.appSetting.findUnique({ where: { key: "onboardingComplete" } }),
  ]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const enrichedSpaces = spaces.map((s) => {
    const monthSpentMinor = s.expenses
      .filter((e) => e.expenseDate >= monthStart)
      .reduce((sum, e) => sum + e.amountMinor, 0);
    const pendingCount = s.expenses.filter((e) => e.status === "PENDING").length;
    const poolTotalMinor = s.contributions.reduce((sum, c) => sum + c.amountMinor, 0);
    return {
      id: s.id,
      name: s.name,
      description: s.description,
      type: s.type,
      currency: s.currency,
      monthlyBudgetMinor: s.monthlyBudgetMinor,
      icon: s.icon,
      color: s.color,
      inviteCode: s.inviteCode,
      requireApprovalAboveMinor: s.requireApprovalAboveMinor,
      monthSpentMinor,
      pendingCount,
      poolTotalMinor,
      expenseCount: s.expenses.length,
      members: s.members.map((m) => ({
        id: m.id,
        role: m.role,
        userId: m.userId,
        user: m.user,
      })),
    };
  });

  return NextResponse.json({
    activeUser,
    users,
    spaces: enrichedSpaces,
    settings,
    ollama,
    onboardingComplete: onboardingFlag?.value === "true",
  });
}
