export interface BalanceExpense {
  id: string;
  amountMinor: number;
  paidById: string;
  status: string;
  splits: Array<{ userId: string; amountMinor: number; settled: boolean }>;
}

export interface BalanceMember {
  id: string;
  name: string;
  avatarColor: string;
}

export interface MemberNetBalance {
  userId: string;
  name: string;
  avatarColor: string;
  totalPaidMinor: number;
  totalShareMinor: number;
  netMinor: number; // positive = should receive money, negative = owes money
}

export interface SettlementTransfer {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amountMinor: number;
}

export function computeSpaceBalances(
  members: BalanceMember[],
  expenses: BalanceExpense[]
): { memberBalances: MemberNetBalance[]; transfers: SettlementTransfer[] } {
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
  }

  for (const exp of expenses) {
    if (exp.status === "REJECTED") continue;
    paidMap.set(exp.paidById, (paidMap.get(exp.paidById) ?? 0) + exp.amountMinor);
    if (exp.splits.length > 0) {
      for (const s of exp.splits) {
        if (s.settled && s.userId !== exp.paidById) {
          // Already settled: count as zero owed by adding back to payer's side
          paidMap.set(s.userId, (paidMap.get(s.userId) ?? 0) + s.amountMinor);
          paidMap.set(exp.paidById, (paidMap.get(exp.paidById) ?? 0) - s.amountMinor);
        }
        shareMap.set(s.userId, (shareMap.get(s.userId) ?? 0) + s.amountMinor);
      }
    } else {
      shareMap.set(exp.paidById, (shareMap.get(exp.paidById) ?? 0) + exp.amountMinor);
    }
  }

  const memberBalances: MemberNetBalance[] = members.map((m) => {
    const totalPaidMinor = paidMap.get(m.id) ?? 0;
    const totalShareMinor = shareMap.get(m.id) ?? 0;
    return {
      userId: m.id,
      name: m.name,
      avatarColor: m.avatarColor,
      totalPaidMinor,
      totalShareMinor,
      netMinor: totalPaidMinor - totalShareMinor,
    };
  });

  // Greedy minimal settlement transfers
  const creditors = memberBalances
    .filter((b) => b.netMinor > 50)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.netMinor - a.netMinor);
  const debtors = memberBalances
    .filter((b) => b.netMinor < -50)
    .map((b) => ({ ...b, netMinor: Math.abs(b.netMinor) }))
    .sort((a, b) => b.netMinor - a.netMinor);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amt = Math.min(d.netMinor, c.netMinor);
    if (amt > 0) {
      transfers.push({
        fromUserId: d.userId,
        fromName: d.name,
        toUserId: c.userId,
        toName: c.name,
        amountMinor: amt,
      });
    }
    d.netMinor -= amt;
    c.netMinor -= amt;
    if (d.netMinor <= 50) i++;
    if (c.netMinor <= 50) j++;
  }

  return { memberBalances, transfers };
}
