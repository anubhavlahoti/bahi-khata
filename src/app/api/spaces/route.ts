import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/settings";

const CreateSpaceSchema = z.object({
  name: z.string().min(1).max(60),
  description: z.string().max(200).optional().nullable(),
  type: z.enum(["PERSONAL", "FAMILY", "FLATMATES", "TRIP", "TEAM"]).default("FAMILY"),
  monthlyBudgetRupees: z.number().positive().max(10000000).default(25000),
  requireApprovalAboveRupees: z.number().nonnegative().nullable().optional(),
  icon: z.string().max(20).optional(),
  color: z.string().max(20).optional(),
});

function makeInviteCode(name: string): string {
  const prefix = name
    .replace(/[^a-zA-Z]/g, "")
    .slice(0, 4)
    .toUpperCase() || "SPAC";
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export async function GET() {
  const spaces = await prisma.space.findMany({
    include: {
      members: { include: { user: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ spaces });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateSpaceSchema.parse(body);
    const activeUser = await getActiveUser();
    if (!activeUser) {
      return NextResponse.json({ error: "No active user found" }, { status: 400 });
    }

    const iconMap: Record<string, string> = {
      PERSONAL: "user",
      FAMILY: "home",
      FLATMATES: "users",
      TRIP: "plane",
      TEAM: "briefcase",
    };
    const colorMap: Record<string, string> = {
      PERSONAL: "#3d6b58",
      FAMILY: "#0f4c3a",
      FLATMATES: "#4d6d63",
      TRIP: "#2f6b7d",
      TEAM: "#c06c3b",
    };

    const space = await prisma.space.create({
      data: {
        name: parsed.name.trim(),
        description: parsed.description?.trim() || null,
        type: parsed.type,
        currency: "INR",
        monthlyBudgetMinor: Math.round(parsed.monthlyBudgetRupees * 100),
        requireApprovalAboveMinor:
          parsed.requireApprovalAboveRupees && parsed.requireApprovalAboveRupees > 0
            ? Math.round(parsed.requireApprovalAboveRupees * 100)
            : null,
        icon: parsed.icon || iconMap[parsed.type] || "home",
        color: parsed.color || colorMap[parsed.type] || "#0f4c3a",
        inviteCode: makeInviteCode(parsed.name),
        members: {
          create: { userId: activeUser.id, role: "OWNER" },
        },
        messages: {
          create: {
            role: "ASSISTANT",
            content: `Welcome to ${parsed.name.trim()}! Tell me what you spent, tap the mic, or share a receipt photo to get started.`,
            metadata: JSON.stringify({ kind: "welcome" }),
          },
        },
        activities: {
          create: {
            actorId: activeUser.id,
            type: "SPACE_UPDATED",
            summary: `${activeUser.name} created the space "${parsed.name.trim()}"`,
          },
        },
      },
      include: {
        members: { include: { user: true } },
      },
    });

    return NextResponse.json({ space }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid space data" },
      { status: 400 }
    );
  }
}
