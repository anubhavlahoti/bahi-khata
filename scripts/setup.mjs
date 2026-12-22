import { existsSync, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const envPath = path.join(root, ".env");
const envExamplePath = path.join(root, ".env.example");
const uploadsDir = path.join(root, "public", "uploads");

console.log("\n🪔 Setting up बही-खाता (Bahi-Khata)...\n");

// 1. Ensure .env exists (never overwrite existing)
if (!existsSync(envPath)) {
  if (existsSync(envExamplePath)) {
    copyFileSync(envExamplePath, envPath);
    console.log("✓ Created .env from .env.example");
  } else {
    writeFileSync(
      envPath,
      [
        'DATABASE_URL="file:./dev.db"',
        'OLLAMA_BASE_URL="http://127.0.0.1:11434"',
        'OLLAMA_MODEL="gemma4:e4b"',
        'WHATSAPP_VERIFY_TOKEN="bahi-khata-dev-verify-token"',
        "",
      ].join("\n")
    );
    console.log("✓ Created default .env");
  }
} else {
  console.log("✓ Existing .env found (kept unchanged)");
}

// 2. Ensure uploads directory exists
mkdirSync(uploadsDir, { recursive: true });
console.log("✓ Ensured public/uploads/ directory exists");

// 3. Generate Prisma client and push SQLite schema
console.log("→ Setting up local SQLite database...");
execSync("npx prisma generate", { stdio: "inherit" });
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
console.log("✓ SQLite database is ready (prisma/dev.db)");

// 4. Optional Ollama check
const ollamaUrl = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
console.log(`\n→ Checking local Ollama at ${ollamaUrl}...`);
try {
  const res = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const models = (data.models || []).map((m) => m.name);
  if (models.length === 0) {
    console.log("! Ollama is running, but no models are installed yet.");
    console.log("  Pull a recommended model:");
    console.log("    ollama pull gemma4:e2b   # faster, great for 8 GB RAM");
    console.log("    ollama pull gemma4:e4b   # best quality, great for 16 GB+ RAM");
  } else {
    console.log(`✓ Ollama connected! Available models: ${models.join(", ")}`);
  }
} catch {
  console.log("! Could not reach Ollama right now (optional — fallback parser still works).");
  console.log("  To enable full AI chat & receipt scanning:");
  console.log("    1. Install Ollama from https://ollama.com");
  console.log("    2. Run: ollama pull gemma4:e2b   (or gemma4:e4b)");
}

console.log("\n✅ Setup complete! Start the app with:");
console.log("   npm run dev");
console.log("   Then open http://localhost:3000/app to enter your name & family.\n");
console.log("   (Want sample demo data instead? Run: npm run db:seed)\n");
