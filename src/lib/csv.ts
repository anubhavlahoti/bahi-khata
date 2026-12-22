import { normalizeCategory } from "./llm";

export interface ParsedCsvRow {
  title: string;
  merchant: string | null;
  amountRupees: number;
  date: string;
  category: string;
  note: string | null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseExpenseCsv(text: string): ParsedCsvRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());

  const findIdx = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const dateIdx = findIdx([/date/, /time/, /when/]);
  const titleIdx = findIdx([/title/, /desc/, /narration/, /particular/, /item/, /name/, /memo/]);
  const merchantIdx = findIdx([/merchant/, /vendor/, /payee/, /store/]);
  const amountIdx = findIdx([/amount/, /total/, /debit/, /spent/, /value/, /price/, /rs|inr/]);
  const catIdx = findIdx([/categ/, /type/, /group/]);
  const noteIdx = findIdx([/note/, /remark/, /comment/]);

  const rows: ParsedCsvRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r], delimiter);
    const rawAmt = amountIdx >= 0 ? cols[amountIdx] ?? "" : cols[1] ?? "";
    const cleanedAmt = parseFloat(rawAmt.replace(/[^0-9.\-]/g, ""));
    if (Number.isNaN(cleanedAmt) || cleanedAmt === 0) continue;

    const rawTitle =
      (titleIdx >= 0 ? cols[titleIdx] : "") ||
      (merchantIdx >= 0 ? cols[merchantIdx] : "") ||
      cols[0] ||
      "Imported expense";
    const merchant = merchantIdx >= 0 && cols[merchantIdx] ? cols[merchantIdx] : null;
    const rawDate = dateIdx >= 0 ? cols[dateIdx] : "";
    let isoDate = new Date().toISOString().slice(0, 10);
    if (rawDate) {
      const parsed = new Date(rawDate);
      if (!Number.isNaN(parsed.getTime())) {
        isoDate = parsed.toISOString().slice(0, 10);
      } else {
        const dmy = rawDate.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
        if (dmy) {
          const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
          isoDate = `${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
        }
      }
    }

    const category = normalizeCategory(catIdx >= 0 ? cols[catIdx] : `${rawTitle} ${merchant ?? ""}`);
    rows.push({
      title: rawTitle.slice(0, 80),
      merchant: merchant ? merchant.slice(0, 80) : null,
      amountRupees: Math.abs(cleanedAmt),
      date: isoDate,
      category,
      note: noteIdx >= 0 && cols[noteIdx] ? cols[noteIdx].slice(0, 200) : null,
    });
  }
  return rows.slice(0, 200);
}

export function expensesToCsv(
  expenses: Array<{
    expenseDate: string | Date;
    title: string;
    merchant?: string | null;
    category: string;
    amountMinor: number;
    paidBy: { name: string };
    status: string;
    source: string;
    note?: string | null;
  }>
): string {
  const esc = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["Date", "Title", "Merchant", "Category", "Amount (INR)", "Paid By", "Status", "Source", "Note"];
  const lines = [header.join(",")];
  for (const e of expenses) {
    const d = typeof e.expenseDate === "string" ? e.expenseDate.slice(0, 10) : e.expenseDate.toISOString().slice(0, 10);
    lines.push(
      [
        d,
        e.title,
        e.merchant ?? "",
        e.category,
        (e.amountMinor / 100).toFixed(2),
        e.paidBy.name,
        e.status,
        e.source,
        e.note ?? "",
      ]
        .map(esc)
        .join(",")
    );
  }
  return lines.join("\n");
}
