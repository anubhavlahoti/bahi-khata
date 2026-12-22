import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getRuntimeSettings, updateRuntimeSettings } from "@/lib/settings";
import { checkOllamaStatus } from "@/lib/llm";

const SettingsPatchSchema = z.object({
  ollamaBaseUrl: z.string().url().optional(),
  ollamaModel: z.string().min(1).max(80).optional(),
  activeUserEmail: z.string().email().optional(),
});

export async function GET() {
  const settings = await getRuntimeSettings();
  const ollama = await checkOllamaStatus();
  return NextResponse.json({ settings, ollama });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SettingsPatchSchema.parse(body);
    const settings = await updateRuntimeSettings(parsed);
    const ollama = await checkOllamaStatus(settings.ollamaBaseUrl);
    return NextResponse.json({ settings, ollama });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid settings" },
      { status: 400 }
    );
  }
}
