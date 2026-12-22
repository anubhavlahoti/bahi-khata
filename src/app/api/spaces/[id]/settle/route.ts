import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/constants";

const SettleSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amountMinor: z.number().int().positive(),
});

export async function POST(req: NextRequest, ctx: RouteContext<"/api/spaces/[id]/settle">) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const parsed = SettleSchema.parse(body);

    const [fromUser, toUser] = await Promise.all([
      prisma.user.findUnique({ where: { id: parsed.fromUserId } }),
      prisma.user.findUnique({ where: { id: parsed.toUserId } }),
    ]);

    if (!fromUser || !toUser) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Mark unsettled splits where fromUser owes toUser as settled
    await prisma.expenseSplit.updateMany({
      where: {
        userId: parsed.fromUserId,
        settled: false,
        expense: { spaceId: id, paidById: parsed.toUserId },
      },
      data: { settled: true },
    });

    await prisma.activityLog.create({
      data: {
        spaceId: id,
        actorId: parsed.fromUserId,
        type: "SETTLEMENT",
        summary: `${fromUser.name} settled ${formatINR(parsed.amountMinor)} with ${toUser.name}`,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record settlement" },
      { status: 400 }
    );
  }
}
