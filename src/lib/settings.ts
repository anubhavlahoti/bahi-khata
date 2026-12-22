import { prisma } from "./prisma";

export interface RuntimeSettings {
  ollamaBaseUrl: string;
  ollamaModel: string;
  activeUserEmail: string;
}

const DEFAULTS: RuntimeSettings = {
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "gemma4:e4b",
  activeUserEmail: "aarav@bahi-khata.local",
};

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: ["ollamaBaseUrl", "ollamaModel", "activeUserEmail"] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    ollamaBaseUrl: (map.get("ollamaBaseUrl") || DEFAULTS.ollamaBaseUrl).replace(/\/+$/, ""),
    ollamaModel: map.get("ollamaModel") || DEFAULTS.ollamaModel,
    activeUserEmail: map.get("activeUserEmail") || DEFAULTS.activeUserEmail,
  };
}

export async function updateRuntimeSettings(patch: Partial<RuntimeSettings>): Promise<RuntimeSettings> {
  const entries = Object.entries(patch).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim().length > 0
  );
  for (const [key, value] of entries) {
    await prisma.appSetting.upsert({
      where: { key },
      update: { value: value.trim() },
      create: { key, value: value.trim() },
    });
  }
  return getRuntimeSettings();
}

export async function getActiveUser() {
  const settings = await getRuntimeSettings();
  let user = await prisma.user.findUnique({ where: { email: settings.activeUserEmail } });
  if (!user) {
    user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  }
  return user;
}
