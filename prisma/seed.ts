import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function daysAgo(days: number, hour = 13, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function monthsAgo(months: number, day = 12): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, 25));
  d.setHours(18, 30, 0, 0);
  return d;
}

async function main() {
  const existing = await prisma.space.count();
  if (existing > 0) {
    console.log("Database already seeded — skipping.");
    return;
  }

  console.log("Seeding बही-खाता database...");

  // Create demo users
  const [aarav, riya, kabir, ananya] = await Promise.all([
    prisma.user.create({
      data: {
        name: "Aarav",
        email: "aarav@bahi-khata.local",
        phone: "+919800000001",
        avatarColor: "#0f4c3a",
      },
    }),
    prisma.user.create({
      data: {
        name: "Riya",
        email: "riya@bahi-khata.local",
        phone: "+919800000002",
        avatarColor: "#b55d53",
      },
    }),
    prisma.user.create({
      data: {
        name: "Kabir",
        email: "kabir@bahi-khata.local",
        phone: "+919800000003",
        avatarColor: "#2f6b7d",
      },
    }),
    prisma.user.create({
      data: {
        name: "Ananya",
        email: "ananya@bahi-khata.local",
        phone: "+919800000004",
        avatarColor: "#c06c3b",
      },
    }),
  ]);

  // Space 1: Home expenses (Family)
  const homeSpace = await prisma.space.create({
    data: {
      name: "Home expenses",
      description: "Shared monthly budget for groceries, bills, and family outings.",
      type: "FAMILY",
      currency: "INR",
      monthlyBudgetMinor: 4500000, // ₹45,000
      icon: "home",
      color: "#0f4c3a",
      inviteCode: "HOME-2026",
      requireApprovalAboveMinor: 500000, // ₹5,000 approval threshold
    },
  });

  // Space 2: My spending (Personal)
  const personalSpace = await prisma.space.create({
    data: {
      name: "My spending",
      description: "Everyday coffee, commute, subscriptions, and personal purchases.",
      type: "PERSONAL",
      currency: "INR",
      monthlyBudgetMinor: 2000000, // ₹20,000
      icon: "user",
      color: "#3d6b58",
      inviteCode: "MINE-8821",
      requireApprovalAboveMinor: null,
    },
  });

  // Space 3: Goa trip (Group trip)
  const goaSpace = await prisma.space.create({
    data: {
      name: "Goa trip",
      description: "Flights, stays, scooters, cafes, and shared beach expenses.",
      type: "TRIP",
      currency: "INR",
      monthlyBudgetMinor: 6000000, // ₹60,000
      icon: "plane",
      color: "#2f6b7d",
      inviteCode: "GOA-4402",
      requireApprovalAboveMinor: 800000, // ₹8,000
    },
  });

  // Memberships
  await prisma.spaceMember.createMany({
    data: [
      { spaceId: homeSpace.id, userId: aarav.id, role: "OWNER" },
      { spaceId: homeSpace.id, userId: riya.id, role: "ADMIN" },
      { spaceId: personalSpace.id, userId: aarav.id, role: "OWNER" },
      { spaceId: goaSpace.id, userId: aarav.id, role: "OWNER" },
      { spaceId: goaSpace.id, userId: riya.id, role: "MEMBER" },
      { spaceId: goaSpace.id, userId: kabir.id, role: "MEMBER" },
      { spaceId: goaSpace.id, userId: ananya.id, role: "MEMBER" },
    ],
  });

  // Helper to create expense + equal splits
  async function addExpense(params: {
    spaceId: string;
    title: string;
    merchant?: string;
    amountRupees: number;
    category: string;
    paidById: string;
    createdById?: string;
    splitAmong: string[];
    date: Date;
    status?: string;
    source?: string;
    note?: string;
  }) {
    const amountMinor = Math.round(params.amountRupees * 100);
    const count = params.splitAmong.length;
    const base = Math.floor(amountMinor / count);
    const rem = amountMinor - base * count;

    const exp = await prisma.expense.create({
      data: {
        spaceId: params.spaceId,
        title: params.title,
        merchant: params.merchant,
        amountMinor,
        currency: "INR",
        category: params.category,
        note: params.note,
        expenseDate: params.date,
        paidById: params.paidById,
        createdById: params.createdById ?? params.paidById,
        status: params.status ?? "APPROVED",
        source: params.source ?? "CHAT",
        splits: {
          create: params.splitAmong.map((uid, idx) => ({
            userId: uid,
            amountMinor: base + (idx < rem ? 1 : 0),
            settled: uid === params.paidById,
          })),
        },
      },
    });
    return exp;
  }

  // Home Expenses (current month + past 2 months for charts)
  const homeDinner = await addExpense({
    spaceId: homeSpace.id,
    title: "Dinner with everyone",
    merchant: "Toit Kitchen",
    amountRupees: 1850,
    category: "Dining",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(1, 21, 15),
    source: "CHAT",
  });

  const homeGroceries = await addExpense({
    spaceId: homeSpace.id,
    title: "Weekly groceries",
    merchant: "BigBasket",
    amountRupees: 2140,
    category: "Groceries",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(2, 11, 40),
    source: "RECEIPT",
  });

  await addExpense({
    spaceId: homeSpace.id,
    title: "Electricity bill",
    merchant: "BESCOM",
    amountRupees: 3280,
    category: "Utilities",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(4, 10, 0),
    source: "MANUAL",
  });

  await addExpense({
    spaceId: homeSpace.id,
    title: "House rent share",
    merchant: "Landlord UPI",
    amountRupees: 18000,
    category: "Rent & Bills",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(6, 9, 30),
    source: "MANUAL",
  });

  await addExpense({
    spaceId: homeSpace.id,
    title: "Fresh veggies & milk",
    merchant: "Zepto",
    amountRupees: 940,
    category: "Groceries",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(8, 8, 15),
    source: "RECEIPT",
  });

  await addExpense({
    spaceId: homeSpace.id,
    title: "Broadband internet",
    merchant: "Airtel Fiber",
    amountRupees: 1179,
    category: "Utilities",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(10, 14, 20),
    source: "CHAT",
  });

  await addExpense({
    spaceId: homeSpace.id,
    title: "Pharmacy & essentials",
    merchant: "Apollo Pharmacy",
    amountRupees: 860,
    category: "Health",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(12, 17, 50),
    source: "RECEIPT",
  });

  // Pending approval in Home
  const homeAppliance = await addExpense({
    spaceId: homeSpace.id,
    title: "Water purifier filter kit",
    merchant: "Urban Company",
    amountRupees: 5490,
    category: "Household",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: daysAgo(1, 15, 0),
    status: "PENDING",
    source: "RECEIPT",
    note: "Annual RO membrane + candle replacement",
  });

  // Historical Home expenses (past 3 months) for trend charts
  await addExpense({
    spaceId: homeSpace.id,
    title: "Monthly household total",
    merchant: "Rent & Bills",
    amountRupees: 34200,
    category: "Rent & Bills",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: monthsAgo(1, 10),
    source: "MANUAL",
  });
  await addExpense({
    spaceId: homeSpace.id,
    title: "Groceries & dining",
    merchant: "BigBasket",
    amountRupees: 11400,
    category: "Groceries",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: monthsAgo(1, 18),
    source: "CSV",
  });
  await addExpense({
    spaceId: homeSpace.id,
    title: "Monthly household total",
    merchant: "Rent & Bills",
    amountRupees: 31800,
    category: "Rent & Bills",
    paidById: aarav.id,
    splitAmong: [aarav.id, riya.id],
    date: monthsAgo(2, 10),
    source: "MANUAL",
  });
  await addExpense({
    spaceId: homeSpace.id,
    title: "Household groceries",
    merchant: "DMart",
    amountRupees: 9650,
    category: "Groceries",
    paidById: riya.id,
    splitAmong: [aarav.id, riya.id],
    date: monthsAgo(2, 20),
    source: "CSV",
  });

  // Personal Space Expenses
  await addExpense({
    spaceId: personalSpace.id,
    title: "Cold brew & croissant",
    merchant: "Third Wave Coffee",
    amountRupees: 460,
    category: "Dining",
    paidById: aarav.id,
    splitAmong: [aarav.id],
    date: daysAgo(1, 10, 30),
    source: "CHAT",
  });
  await addExpense({
    spaceId: personalSpace.id,
    title: "Metro card top-up",
    merchant: "Namma Metro",
    amountRupees: 500,
    category: "Transport",
    paidById: aarav.id,
    splitAmong: [aarav.id],
    date: daysAgo(3, 9, 0),
    source: "CHAT",
  });
  await addExpense({
    spaceId: personalSpace.id,
    title: "Running shoes",
    merchant: "Nike",
    amountRupees: 4299,
    category: "Shopping",
    paidById: aarav.id,
    splitAmong: [aarav.id],
    date: daysAgo(5, 16, 40),
    source: "RECEIPT",
  });
  await addExpense({
    spaceId: personalSpace.id,
    title: "Spotify & cloud storage",
    merchant: "Subscriptions",
    amountRupees: 649,
    category: "Subscriptions",
    paidById: aarav.id,
    splitAmong: [aarav.id],
    date: daysAgo(9, 12, 0),
    source: "MANUAL",
  });
  await addExpense({
    spaceId: personalSpace.id,
    title: "Uber to office",
    merchant: "Uber",
    amountRupees: 342,
    category: "Transport",
    paidById: aarav.id,
    splitAmong: [aarav.id],
    date: daysAgo(2, 9, 15),
    source: "CHAT",
  });

  // Goa Trip Expenses
  const allGoa = [aarav.id, riya.id, kabir.id, ananya.id];
  await addExpense({
    spaceId: goaSpace.id,
    title: "Beachfront villa booking",
    merchant: "Airbnb Anjuna",
    amountRupees: 18400,
    category: "Travel",
    paidById: aarav.id,
    splitAmong: allGoa,
    date: daysAgo(5, 14, 0),
    source: "RECEIPT",
  });
  await addExpense({
    spaceId: goaSpace.id,
    title: "Uber to the airport",
    merchant: "Uber",
    amountRupees: 684,
    category: "Transport",
    paidById: riya.id,
    splitAmong: allGoa,
    date: daysAgo(3, 6, 15),
    source: "CHAT",
  });
  await addExpense({
    spaceId: goaSpace.id,
    title: "Scooter rentals (2 days)",
    merchant: "Goa Wheels",
    amountRupees: 2400,
    category: "Transport",
    paidById: kabir.id,
    splitAmong: allGoa,
    date: daysAgo(2, 11, 0),
    source: "CHAT",
  });
  await addExpense({
    spaceId: goaSpace.id,
    title: "Sunset seafood dinner",
    merchant: "Thalassa",
    amountRupees: 6200,
    category: "Dining",
    paidById: ananya.id,
    splitAmong: allGoa,
    date: daysAgo(1, 20, 30),
    source: "RECEIPT",
  });
  await addExpense({
    spaceId: goaSpace.id,
    title: "Kayaking & water sports",
    merchant: "Baga Adventures",
    amountRupees: 8800,
    category: "Entertainment",
    paidById: kabir.id,
    splitAmong: allGoa,
    date: daysAgo(1, 13, 20),
    status: "PENDING",
    source: "CHAT",
    note: "Needs confirmation from group before final split",
  });

  // Shared Contributions / Pool
  await prisma.contribution.createMany({
    data: [
      {
        spaceId: homeSpace.id,
        userId: aarav.id,
        amountMinor: 2500000,
        note: "December household pool",
        contributedAt: daysAgo(12, 9, 0),
      },
      {
        spaceId: homeSpace.id,
        userId: riya.id,
        amountMinor: 2000000,
        note: "December household pool",
        contributedAt: daysAgo(11, 18, 0),
      },
      {
        spaceId: goaSpace.id,
        userId: aarav.id,
        amountMinor: 1000000,
        note: "Trip kitty deposit",
        contributedAt: daysAgo(7, 12, 0),
      },
      {
        spaceId: goaSpace.id,
        userId: riya.id,
        amountMinor: 1000000,
        note: "Trip kitty deposit",
        contributedAt: daysAgo(7, 13, 0),
      },
      {
        spaceId: goaSpace.id,
        userId: kabir.id,
        amountMinor: 1000000,
        note: "Trip kitty deposit",
        contributedAt: daysAgo(6, 15, 0),
      },
      {
        spaceId: goaSpace.id,
        userId: ananya.id,
        amountMinor: 1000000,
        note: "Trip kitty deposit",
        contributedAt: daysAgo(6, 16, 0),
      },
    ],
  });

  // Seed Chat History so Chat looks alive immediately
  await prisma.chatMessage.createMany({
    data: [
      {
        spaceId: homeSpace.id,
        role: "ASSISTANT",
        content:
          "Welcome to Home expenses! Tell me what you spent in plain words, tap the mic to speak, or drop a receipt photo / CSV.",
        metadata: JSON.stringify({ kind: "welcome" }),
        createdAt: daysAgo(3, 9, 0),
      },
      {
        spaceId: homeSpace.id,
        userId: aarav.id,
        role: "USER",
        content: "Dinner with everyone was ₹1,850.",
        metadata: JSON.stringify({ channel: "web" }),
        createdAt: daysAgo(1, 21, 13),
      },
      {
        spaceId: homeSpace.id,
        role: "ASSISTANT",
        content: "Got it — Dinner for ₹1,850 under Dining. Who paid for it?",
        metadata: JSON.stringify({
          kind: "follow_up",
          provider: "ollama:gemma4:e4b",
          choices: ["I paid", "Riya paid"],
        }),
        createdAt: daysAgo(1, 21, 14),
      },
      {
        spaceId: homeSpace.id,
        userId: aarav.id,
        role: "USER",
        content: "I paid. Add it to our home budget.",
        metadata: JSON.stringify({ channel: "web" }),
        createdAt: daysAgo(1, 21, 15),
      },
      {
        spaceId: homeSpace.id,
        role: "ASSISTANT",
        content: "Added to Home expenses and split equally with Riya.",
        metadata: JSON.stringify({
          kind: "expense_created",
          expenseId: homeDinner.id,
          provider: "ollama:gemma4:e4b",
        }),
        createdAt: daysAgo(1, 21, 15),
      },
      {
        spaceId: goaSpace.id,
        role: "ASSISTANT",
        content:
          "Ready for Goa trip! Just say something like \"Beach cafe lunch was ₹1,400, Kabir paid\" or upload a bill photo.",
        metadata: JSON.stringify({ kind: "welcome" }),
        createdAt: daysAgo(4, 10, 0),
      },
      {
        spaceId: personalSpace.id,
        role: "ASSISTANT",
        content:
          "Personal space active. Everything you log here is just for you — no payer follow-ups needed!",
        metadata: JSON.stringify({ kind: "welcome" }),
        createdAt: daysAgo(4, 10, 0),
      },
    ],
  });

  // Seed Activity Logs
  await prisma.activityLog.createMany({
    data: [
      {
        spaceId: homeSpace.id,
        actorId: aarav.id,
        type: "EXPENSE_ADDED",
        summary: "Aarav added Dinner with everyone (₹1,850) via chat",
        expenseId: homeDinner.id,
        createdAt: daysAgo(1, 21, 15),
      },
      {
        spaceId: homeSpace.id,
        actorId: riya.id,
        type: "EXPENSE_ADDED",
        summary: "Riya uploaded BigBasket receipt (₹2,140)",
        expenseId: homeGroceries.id,
        createdAt: daysAgo(2, 11, 40),
      },
      {
        spaceId: homeSpace.id,
        actorId: riya.id,
        type: "EXPENSE_ADDED",
        summary: "Riya submitted Water purifier filter kit (₹5,490) — awaiting approval",
        expenseId: homeAppliance.id,
        createdAt: daysAgo(1, 15, 0),
      },
      {
        spaceId: homeSpace.id,
        actorId: aarav.id,
        type: "CONTRIBUTION",
        summary: "Aarav contributed ₹25,000 to the household pool",
        createdAt: daysAgo(12, 9, 0),
      },
      {
        spaceId: goaSpace.id,
        actorId: ananya.id,
        type: "EXPENSE_ADDED",
        summary: "Ananya uploaded Sunset seafood dinner receipt (₹6,200)",
        createdAt: daysAgo(1, 20, 30),
      },
      {
        spaceId: goaSpace.id,
        actorId: kabir.id,
        type: "EXPENSE_ADDED",
        summary: "Kabir submitted Kayaking & water sports (₹8,800) — awaiting approval",
        createdAt: daysAgo(1, 13, 20),
      },
    ],
  });

  // Default LLM settings
  await prisma.appSetting.createMany({
    data: [
      { key: "ollamaBaseUrl", value: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434" },
      { key: "ollamaModel", value: process.env.OLLAMA_MODEL ?? "gemma4:e4b" },
      { key: "activeUserEmail", value: aarav.email },
    ],
  });

  console.log("Seed complete!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
