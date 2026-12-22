import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { processIncomingMessage } from "@/lib/expense-service";
import { getActiveUser } from "@/lib/settings";

const SendChatSchema = z.object({
  spaceId: z.string().min(1),
  text: z.string().min(1).max(1500),
  channel: z.enum(["web", "whatsapp", "voice"]).default("web"),
});

export async function GET(req: NextRequest) {
  const spaceId = req.nextUrl.searchParams.get("spaceId");
  if (!spaceId) {
    return NextResponse.json({ error: "spaceId is required" }, { status: 400 });
  }
  const activeUser = await getActiveUser();

  const [messages, draft] = await Promise.all([
    prisma.chatMessage.findMany({
      where: { spaceId },
      include: { user: { select: { id: true, name: true, avatarColor: true } } },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
    activeUser
      ? prisma.pendingDraft.findUnique({
          where: { spaceId_userId: { spaceId, userId: activeUser.id } },
        })
      : null,
  ]);

  const parsedMessages = messages.map((m) => {
    let metadata: Record<string, unknown> = {};
    if (m.metadata) {
      try {
        metadata = JSON.parse(m.metadata);
      } catch {
        metadata = {};
      }
    }
    return {
      id: m.id,
      role: m.role,
      content: m.content,
      user: m.user,
      metadata,
      createdAt: m.createdAt.toISOString(),
    };
  });

  // Load any linked expenses referenced by expense_created messages
  const expenseIds = parsedMessages
    .map((m) => (typeof m.metadata.expenseId === "string" ? m.metadata.expenseId : null))
    .filter((id): id is string => Boolean(id));

  const linkedExpenses =
    expenseIds.length > 0
      ? await prisma.expense.findMany({
          where: { id: { in: expenseIds } },
          include: {
            paidBy: { select: { id: true, name: true, avatarColor: true } },
            splits: { include: { user: { select: { id: true, name: true } } } },
          },
        })
      : [];

  const expenseMap = Object.fromEntries(linkedExpenses.map((e) => [e.id, e]));

  return NextResponse.json({
    messages: parsedMessages,
    linkedExpenses: expenseMap,
    pendingDraft: draft ? JSON.parse(draft.dataJson) : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SendChatSchema.parse(body);
    const activeUser = await getActiveUser();
    if (!activeUser) {
      return NextResponse.json({ error: "No active user found" }, { status: 400 });
    }

    const result = await processIncomingMessage({
      spaceId: parsed.spaceId,
      userId: activeUser.id,
      text: parsed.text,
      channel: parsed.channel,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Chat processing failed" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const spaceId = req.nextUrl.searchParams.get("spaceId");
  const activeUser = await getActiveUser();
  if (spaceId && activeUser) {
    await prisma.pendingDraft.deleteMany({
      where: { spaceId, userId: activeUser.id },
    });
  }
  return NextResponse.json({ ok: true });
}
