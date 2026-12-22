export interface UserDTO {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  avatarColor: string;
}

export interface SpaceMemberDTO {
  id: string;
  role: string;
  userId: string;
  user: UserDTO;
}

export interface SpaceDTO {
  id: string;
  name: string;
  description?: string | null;
  type: string;
  currency: string;
  monthlyBudgetMinor: number;
  icon: string;
  color: string;
  inviteCode: string;
  requireApprovalAboveMinor: number | null;
  monthSpentMinor?: number;
  pendingCount?: number;
  poolTotalMinor?: number;
  expenseCount?: number;
  members: SpaceMemberDTO[];
}

export interface ExpenseSplitDTO {
  id: string;
  userId: string;
  amountMinor: number;
  settled: boolean;
  user: Pick<UserDTO, "id" | "name" | "avatarColor">;
}

export interface ExpenseDTO {
  id: string;
  spaceId: string;
  amountMinor: number;
  currency: string;
  title: string;
  merchant?: string | null;
  category: string;
  note?: string | null;
  expenseDate: string;
  paidById: string;
  createdById: string;
  status: "APPROVED" | "PENDING" | "REJECTED";
  source: "CHAT" | "RECEIPT" | "CSV" | "MANUAL" | "WHATSAPP";
  receiptUrl?: string | null;
  receiptMeta?: string | null;
  approvedNote?: string | null;
  createdAt: string;
  paidBy: Pick<UserDTO, "id" | "name" | "avatarColor">;
  splits: ExpenseSplitDTO[];
}

export interface ChatMessageDTO {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  user?: Pick<UserDTO, "id" | "name" | "avatarColor"> | null;
  metadata: {
    kind?: string;
    expenseId?: string;
    choices?: string[];
    draft?: Record<string, unknown>;
    missing?: string[];
    channel?: string;
    provider?: string;
    usedFallback?: boolean;
  };
  createdAt: string;
}

export interface ContributionDTO {
  id: string;
  spaceId: string;
  userId: string;
  amountMinor: number;
  note?: string | null;
  contributedAt: string;
  user: Pick<UserDTO, "id" | "name" | "avatarColor">;
}

export interface ActivityDTO {
  id: string;
  type: string;
  summary: string;
  expenseId?: string | null;
  createdAt: string;
  actor?: Pick<UserDTO, "id" | "name" | "avatarColor"> | null;
}

export interface MemberBalanceDTO {
  userId: string;
  name: string;
  avatarColor: string;
  totalPaidMinor: number;
  totalShareMinor: number;
  netMinor: number;
}

export interface SettlementTransferDTO {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amountMinor: number;
}

export interface OllamaModelDTO {
  name: string;
  size: number;
  modifiedAt: string;
  parameterSize?: string;
  family?: string;
}

export interface OllamaStatusDTO {
  online: boolean;
  baseUrl: string;
  activeModel: string;
  models: OllamaModelDTO[];
  error?: string;
  latencyMs?: number;
}

export interface BootstrapDTO {
  activeUser: UserDTO;
  users: UserDTO[];
  spaces: SpaceDTO[];
  settings: {
    ollamaBaseUrl: string;
    ollamaModel: string;
    activeUserEmail: string;
  };
  ollama: OllamaStatusDTO;
  onboardingComplete?: boolean;
}

export interface ReceiptExtractionDTO {
  merchant?: string | null;
  title?: string | null;
  totalRupees?: number | null;
  date?: string | null;
  category?: string | null;
  taxRupees?: number | null;
  items?: Array<{ name: string; amountRupees?: number | null }>;
  notes?: string | null;
  confidence?: "high" | "medium" | "low";
}

export interface ParsedCsvRowDTO {
  title: string;
  merchant: string | null;
  amountRupees: number;
  date: string;
  category: string;
  note: string | null;
}

export type AppView =
  | "chat"
  | "home"
  | "expenses"
  | "spaces"
  | "approvals"
  | "insights"
  | "activity"
  | "settings";
