import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { processIncomingMessage } from "@/lib/expense-service";
import { getActiveUser } from "@/lib/settings";

/**
 * Meta WhatsApp Cloud API verification challenge (GET)
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || "bahi-khata-dev-verify-token";

  if (mode === "subscribe" && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({
    ok: true,
    webhook: "बही-खाता WhatsApp Cloud API adapter ready",
    hint: "POST Meta webhook payload or { from, text, spaceId? } to test locally.",
  });
}

/**
 * Handles both Meta WhatsApp Cloud API payloads AND simplified local simulator payloads:
 *   { from: "+919800000001", text: "Lunch was ₹420", spaceId?: "..." }
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    let fromPhone = "";
    let text = "";
    let requestedSpaceId = typeof body.spaceId === "string" ? body.spaceId : undefined;

    // 1. Meta WhatsApp Cloud API nested shape
    if (body.object === "whatsapp_business_account" && Array.isArray(body.entry)) {
      const entry = body.entry[0] as { changes?: Array<{ value?: { messages?: Array<{ from?: string; text?: { body?: string } }> } }> };
      const msg = entry?.changes?.[0]?.value?.messages?.[0];
      if (!msg?.text?.body) {
        return NextResponse.json({ ok: true, ignored: "No text message in event" });
      }
      fromPhone = msg.from || "";
      text = msg.text.body;
    } else {
      // 2. Local simulator shape
      fromPhone = typeof body.from === "string" ? body.from : "";
      text = typeof body.text === "string" ? body.text : "";
    }

    if (!text.trim()) {
      return NextResponse.json({ error: "Message text is required" }, { status: 400 });
    }

    // Resolve user by phone or fallback to active demo user
    let user = fromPhone
      ? await prisma.user.findFirst({
          where: { phone: { contains: fromPhone.replace(/[^0-9]/g, "").slice(-10) } },
        })
      : null;
    if (!user) user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "No matching user found" }, { status: 404 });
    }

    // Resolve space (explicit spaceId, else user's first space)
    let spaceId = requestedSpaceId;
    if (!spaceId) {
      const membership = await prisma.spaceMember.findFirst({
        where: { userId: user.id },
        orderBy: { joinedAt: "asc" },
      });
      spaceId = membership?.spaceId;
    }
    if (!spaceId) {
      return NextResponse.json({ error: "No space found for this user" }, { status: 404 });
    }

    const result = await processIncomingMessage({
      spaceId,
      userId: user.id,
      text,
      channel: "whatsapp",
    });

    // Optional: send reply back to Meta Cloud API when credentials are configured
    const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    let outboundSent = false;
    if (waToken && waPhoneId && fromPhone) {
      const outRes = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${waToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: fromPhone,
          text: { body: result.assistantMessage.content },
        }),
      });
      outboundSent = outRes.ok;
    }

    return NextResponse.json({
      ok: true,
      outboundSent,
      spaceId,
      reply: result.assistantMessage.content,
      provider: result.provider,
      createdExpense: result.createdExpense,
      pendingDraft: result.pendingDraft,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 400 }
    );
  }
}
