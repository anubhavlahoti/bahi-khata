import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { extractReceiptFromImage } from "@/lib/llm";
import { parseExpenseCsv } from "@/lib/csv";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json({ error: "File must be under 10 MB" }, { status: 400 });
    }

    const nameLower = file.name.toLowerCase();

    // CSV / TSV bulk import path
    if (
      nameLower.endsWith(".csv") ||
      nameLower.endsWith(".tsv") ||
      nameLower.endsWith(".tab") ||
      file.type.includes("csv") ||
      file.type.includes("tab-separated")
    ) {
      const text = await file.text();
      const rows = parseExpenseCsv(text);
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "Could not find valid expense rows in that CSV/TSV file." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        kind: "csv",
        fileName: file.name,
        rows,
      });
    }

    // PDF path (manual quick review placeholder with safe storage)
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadsDir, { recursive: true });
    const ext = path.extname(file.name).toLowerCase().replace(/[^.a-z0-9]/g, "") || ".bin";
    const storedName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    await writeFile(path.join(uploadsDir, storedName), buffer);
    const receiptUrl = `/uploads/${storedName}`;

    if (nameLower.endsWith(".pdf") || file.type === "application/pdf") {
      return NextResponse.json({
        kind: "receipt",
        fileName: file.name,
        receiptUrl,
        provider: "manual-review",
        usedFallback: true,
        extraction: {
          merchant: file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " "),
          title: "PDF receipt",
          totalRupees: null,
          date: new Date().toISOString().slice(0, 10),
          category: "Other",
          taxRupees: null,
          items: [],
          notes: "PDF attached! Enter the final total below to log it (image receipts are auto-read by local Gemma 4 vision).",
          confidence: "low",
        },
      });
    }

    // Image receipt → Local Ollama Vision (`gemma4:e4b`)
    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Please upload an image (JPG/PNG/WebP), PDF, or CSV/TSV file." },
        { status: 400 }
      );
    }

    const base64 = buffer.toString("base64");
    const result = await extractReceiptFromImage({
      imageBase64: base64,
      mimeType: file.type,
      fileName: file.name,
    });

    return NextResponse.json({
      kind: "receipt",
      fileName: file.name,
      receiptUrl,
      provider: result.provider,
      usedFallback: result.usedFallback,
      extraction: result.data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process file" },
      { status: 500 }
    );
  }
}
