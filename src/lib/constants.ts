export const EXPENSE_CATEGORIES = [
  "Groceries",
  "Dining",
  "Transport",
  "Rent & Bills",
  "Utilities",
  "Shopping",
  "Health",
  "Entertainment",
  "Travel",
  "Subscriptions",
  "Fuel",
  "Education",
  "Household",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_COLORS: Record<string, string> = {
  Groceries: "#1f6b50",
  Dining: "#c06c3b",
  Transport: "#2f6b7d",
  "Rent & Bills": "#0f4c3a",
  Utilities: "#4d6d63",
  Shopping: "#b55d53",
  Health: "#2e8b7a",
  Entertainment: "#8b6d3c",
  Travel: "#357f8c",
  Subscriptions: "#5f6e78",
  Fuel: "#9e6238",
  Education: "#3b5f87",
  Household: "#687a4e",
  Other: "#6f7772",
};

export const SPACE_TYPES = [
  { value: "PERSONAL", label: "Personal", icon: "user" },
  { value: "FAMILY", label: "Family / Home", icon: "home" },
  { value: "FLATMATES", label: "Flatmates", icon: "users" },
  { value: "TRIP", label: "Group trip", icon: "plane" },
  { value: "TEAM", label: "Small team", icon: "briefcase" },
] as const;

export function formatINR(amountMinor: number, options?: { showDecimals?: boolean }): string {
  const rupees = amountMinor / 100;
  const hasDecimals = options?.showDecimals ?? Math.abs(amountMinor % 100) !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);
}

export function formatShortDate(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatDateTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatRelativeTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(date);
}

export function monthKey(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(
    new Date(y, m - 1, 1)
  );
}
