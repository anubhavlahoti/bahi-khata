import { NextRequest, NextResponse } from "next/server";
import { checkOllamaStatus } from "@/lib/llm";

export async function GET(req: NextRequest) {
  const baseUrl = req.nextUrl.searchParams.get("baseUrl") || undefined;
  const status = await checkOllamaStatus(baseUrl);
  return NextResponse.json(status);
}
