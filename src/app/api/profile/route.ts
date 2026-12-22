import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveUser, updateRuntimeSettings } from "@/lib/settings";

const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(60),
  phone: z.string().max(25).optional().nullable(),
  email: z.string().email().optional().nullable(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = UpdateProfileSchema.parse(body);
    const activeUser = await getActiveUser();
    if (!activeUser) {
      return NextResponse.json({ error: "No active user found" }, { status: 404 });
    }

    const nextEmail = parsed.email?.trim().toLowerCase() || activeUser.email;
    const nextPhone = parsed.phone?.trim() || null;

    const updated = await prisma.user.update({
      where: { id: activeUser.id },
      data: {
        name: parsed.name.trim(),
        phone: nextPhone,
        email: nextEmail,
      },
    });

    if (nextEmail !== activeUser.email) {
      await updateRuntimeSettings({ activeUserEmail: nextEmail });
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes("Unique constraint")
        ? "That email or phone number is already used by another member."
        : err instanceof Error
          ? err.message
          : "Could not update profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
