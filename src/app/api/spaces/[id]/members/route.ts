import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/settings";

const AddMemberSchema = z.object({
  name: z.string().min(1).max(60),
  email: z.string().email().optional(),
  phone: z.string().max(25).optional(),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

const PALETTE = ["#0f4c3a", "#b55d53", "#2f6b7d", "#3d6b58", "#c06c3b", "#4d6d63", "#2e8b7a"];

export async function POST(req: NextRequest, ctx: RouteContext<"/api/spaces/[id]/members">) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const parsed = AddMemberSchema.parse(body);
    const activeUser = await getActiveUser();

    const slug = parsed.name.toLowerCase().replace(/[^a-z0-9]/g, "") || "member";
    const email = parsed.email?.toLowerCase() || `${slug}.${Math.floor(Math.random() * 900 + 100)}@bahi-khata.local`;

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          name: parsed.name.trim(),
          email,
          phone: parsed.phone?.trim() || null,
          avatarColor: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        },
      });
    }

    const membership = await prisma.spaceMember.upsert({
      where: { spaceId_userId: { spaceId: id, userId: user.id } },
      update: { role: parsed.role },
      create: { spaceId: id, userId: user.id, role: parsed.role },
      include: { user: true },
    });

    await prisma.activityLog.create({
      data: {
        spaceId: id,
        actorId: activeUser?.id ?? user.id,
        type: "MEMBER_JOINED",
        summary: `${user.name} joined the space`,
      },
    });

    return NextResponse.json({ member: membership }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not add member" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/spaces/[id]/members">) {
  const { id } = await ctx.params;
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) {
    return NextResponse.json({ error: "userId required" }, { status: 400 });
  }
  const members = await prisma.spaceMember.findMany({ where: { spaceId: id } });
  if (members.length <= 1) {
    return NextResponse.json({ error: "A space needs at least one member" }, { status: 400 });
  }
  await prisma.spaceMember.deleteMany({ where: { spaceId: id, userId } });
  return NextResponse.json({ ok: true });
}
