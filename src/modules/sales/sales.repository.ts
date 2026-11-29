import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, participants, sales } from "@/db/schema";

export async function listActionSales(actionId: string) {
  const rows = await db.select({
    id: sales.id,
    quantity: sales.quantity,
    totalAmount: sales.totalAmount,
    status: sales.status,
    createdAt: sales.createdAt,
    participantName: participants.name,
    participantPhone: participants.phone,
  }).from(sales)
    .innerJoin(participants, eq(sales.participantId, participants.id))
    .where(eq(sales.actionId, actionId))
    .orderBy(desc(sales.createdAt));

  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const numberRows = await db.select({
    saleId: actionNumbers.saleId,
    number: actionNumbers.number,
  }).from(actionNumbers)
    .where(inArray(actionNumbers.saleId, ids));

  const numbersBySale = new Map<string, number[]>();
  for (const row of numberRows) {
    if (!row.saleId) continue;
    const numbers = numbersBySale.get(row.saleId) ?? [];
    numbers.push(row.number);
    numbersBySale.set(row.saleId, numbers);
  }

  return rows.map((row) => ({
    ...row,
    numbers: (numbersBySale.get(row.id) ?? []).sort((a, b) => a - b),
  }));
}
