import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/constants";

const ContributionSchema = z.object({
  userId: z.string().min(1),
  amountRupees: z.number().positive().max(10000000),
  note: z.string().max(160).optional().nullable(),
});

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/spaces/[id]/contributions">) {
  const { id } = await ctx.params;
  const contributions = await prisma.contribution.findMany({
    where: { spaceId: id },
    include: { user: { select: { id: true, name: true, avatarColor: true } } },
    orderBy: { contributedAt: "desc" },
  });
  return NextResponse.json({ contributions });
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/spaces/[id]/contributions">) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const parsed = ContributionSchema.parse(body);
    const amountMinor = Math.round(parsed.amountRupees * 100);

    const contribution = await prisma.contribution.create({
      data: {
        spaceId: id,
        userId: parsed.userId,
        amountMinor,
        note: parsed.note?.trim() || null,
      },
      include: { user: { select: { id: true, name: true, avatarColor: true } } },
    });

    await prisma.activityLog.create({
      data: {
        spaceId: id,
        actorId: parsed.userId,
        type: "CONTRIBUTION",
        summary: `${contribution.user.name} contributed ${formatINR(amountMinor)} to the shared pool${parsed.note ? ` (${parsed.note.trim()})` : ""}`,
      },
    });

    return NextResponse.json({ contribution }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to log contribution" },
      { status: 400 }
    );
  }
}
