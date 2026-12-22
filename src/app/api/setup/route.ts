import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRuntimeSettings } from "@/lib/settings";

const FamilyMemberSchema = z.object({
  name: z.string().min(1).max(60),
  phone: z.string().max(25).optional().nullable(),
});

const FreshSetupSchema = z.object({
  user: z.object({
    name: z.string().min(1).max(60),
    phone: z.string().max(25).optional().nullable(),
    email: z.string().email().optional().nullable(),
  }),
  space: z.object({
    name: z.string().min(1).max(60).default("Home expenses"),
    type: z.enum(["PERSONAL", "FAMILY", "FLATMATES", "TRIP", "TEAM"]).default("FAMILY"),
    monthlyBudgetRupees: z.number().positive().max(10000000).default(40000),
  }),
  familyMembers: z.array(FamilyMemberSchema).max(20).default([]),
  includePersonalSpace: z.boolean().default(true),
  personalBudgetRupees: z.number().positive().max(10000000).default(15000),
});

const MEMBER_COLORS = ["#b55d53", "#2f6b7d", "#c06c3b", "#4d6d63", "#8b6d3c", "#3b5f87"];

function makeInviteCode(name: string): string {
  const prefix =
    name
      .replace(/[^a-zA-Z]/g, "")
      .slice(0, 4)
      .toUpperCase() || "HOME";
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = FreshSetupSchema.parse(body);
    const currentSettings = await getRuntimeSettings();

    const cleanName = parsed.user.name.trim();
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, "") || "owner";
    const ownerEmail = parsed.user.email?.trim().toLowerCase() || `${slug}@bahi-khata.local`;
    const ownerPhone = parsed.user.phone?.trim() || null;

    const result = await prisma.$transaction(async (tx) => {
      // Wipe all existing data so user starts completely fresh
      await tx.expenseSplit.deleteMany({});
      await tx.expense.deleteMany({});
      await tx.chatMessage.deleteMany({});
      await tx.contribution.deleteMany({});
      await tx.activityLog.deleteMany({});
      await tx.pendingDraft.deleteMany({});
      await tx.spaceMember.deleteMany({});
      await tx.space.deleteMany({});
      await tx.user.deleteMany({});

      // Create the real owner profile
      const owner = await tx.user.create({
        data: {
          name: cleanName,
          email: ownerEmail,
          phone: ownerPhone,
          avatarColor: "#0f4c3a",
        },
      });

      // Deduplicate and create family members
      const seenPhones = new Set<string>(ownerPhone ? [ownerPhone] : []);
      const familyUsers = [];
      for (let i = 0; i < parsed.familyMembers.length; i++) {
        const m = parsed.familyMembers[i];
        const mName = m.name.trim();
        if (!mName) continue;
        const mSlug = mName.toLowerCase().replace(/[^a-z0-9]/g, "") || `member${i + 1}`;
        let mPhone = m.phone?.trim() || null;
        if (mPhone && seenPhones.has(mPhone)) {
          mPhone = null;
        }
        if (mPhone) seenPhones.add(mPhone);

        const created = await tx.user.create({
          data: {
            name: mName,
            email: `${mSlug}.${i + 1}@bahi-khata.local`,
            phone: mPhone,
            avatarColor: MEMBER_COLORS[i % MEMBER_COLORS.length],
          },
        });
        familyUsers.push(created);
      }

      const spaceType = familyUsers.length === 0 ? "PERSONAL" : parsed.space.type;
      const primarySpace = await tx.space.create({
        data: {
          name: parsed.space.name.trim(),
          description:
            familyUsers.length > 0
              ? `Shared budget for ${cleanName} and ${familyUsers.map((u) => u.name).join(", ")}.`
              : `Personal budget for ${cleanName}.`,
          type: spaceType,
          currency: "INR",
          monthlyBudgetMinor: Math.round(parsed.space.monthlyBudgetRupees * 100),
          icon: spaceType === "PERSONAL" ? "user" : spaceType === "TRIP" ? "plane" : "home",
          color: "#0f4c3a",
          inviteCode: makeInviteCode(parsed.space.name),
          requireApprovalAboveMinor: null,
          members: {
            create: [
              { userId: owner.id, role: "OWNER" },
              ...familyUsers.map((u) => ({ userId: u.id, role: "MEMBER" })),
            ],
          },
          messages: {
            create: {
              role: "ASSISTANT",
              content:
                familyUsers.length > 0
                  ? `Welcome, ${cleanName}! ${parsed.space.name.trim()} is ready for you and ${familyUsers.map((u) => u.name).join(", ")}. Tell me your first expense or drop a receipt photo.`
                  : `Welcome, ${cleanName}! Tell me what you spent or drop a receipt photo to start tracking.`,
              metadata: JSON.stringify({ kind: "welcome" }),
            },
          },
          activities: {
            create: {
              actorId: owner.id,
              type: "SPACE_UPDATED",
              summary: `${cleanName} created ${parsed.space.name.trim()}`,
            },
          },
        },
      });

      let personalSpace = null;
      if (parsed.includePersonalSpace && familyUsers.length > 0) {
        personalSpace = await tx.space.create({
          data: {
            name: "My spending",
            description: `Private everyday spending for ${cleanName}.`,
            type: "PERSONAL",
            currency: "INR",
            monthlyBudgetMinor: Math.round(parsed.personalBudgetRupees * 100),
            icon: "user",
            color: "#3d6b58",
            inviteCode: makeInviteCode("MINE"),
            requireApprovalAboveMinor: null,
            members: {
              create: [{ userId: owner.id, role: "OWNER" }],
            },
            messages: {
              create: {
                role: "ASSISTANT",
                content: `Your private space is ready, ${cleanName}. Everything you log here is just for you.`,
                metadata: JSON.stringify({ kind: "welcome" }),
              },
            },
          },
        });
      }

      // Persist settings & mark onboarding complete
      await tx.appSetting.upsert({
        where: { key: "activeUserEmail" },
        update: { value: ownerEmail },
        create: { key: "activeUserEmail", value: ownerEmail },
      });
      await tx.appSetting.upsert({
        where: { key: "onboardingComplete" },
        update: { value: "true" },
        create: { key: "onboardingComplete", value: "true" },
      });
      await tx.appSetting.upsert({
        where: { key: "ollamaBaseUrl" },
        update: { value: currentSettings.ollamaBaseUrl },
        create: { key: "ollamaBaseUrl", value: currentSettings.ollamaBaseUrl },
      });
      await tx.appSetting.upsert({
        where: { key: "ollamaModel" },
        update: { value: currentSettings.ollamaModel },
        create: { key: "ollamaModel", value: currentSettings.ollamaModel },
      });

      return { owner, primarySpace, personalSpace, familyUsers };
    });

    return NextResponse.json({
      ok: true,
      owner: result.owner,
      primarySpaceId: result.primarySpace.id,
      personalSpaceId: result.personalSpace?.id ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not complete fresh setup" },
      { status: 400 }
    );
  }
}

/** Allows skipping onboarding into existing demo data */
export async function PATCH() {
  await prisma.appSetting.upsert({
    where: { key: "onboardingComplete" },
    update: { value: "true" },
    create: { key: "onboardingComplete", value: "true" },
  });
  return NextResponse.json({ ok: true });
}
