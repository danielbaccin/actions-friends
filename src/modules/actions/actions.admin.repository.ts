import { count, eq, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, sales } from "@/db/schema";

export async function listAdminActions() {
  const rows = await db
    .select({
      id: actions.id,
      slug: actions.slug,
      name: actions.name,
      prizeDescription: actions.prizeDescription,
      startNumber: actions.startNumber,
      endNumber: actions.endNumber,
      unitPrice: actions.unitPrice,
      status: actions.status,
      drawDate: actions.drawDate,
      createdAt: actions.createdAt,
    })
    .from(actions)
    .orderBy(actions.createdAt);

  if (rows.length === 0) return [];

  const stats = await db
    .select({
      actionId: actionNumbers.actionId,
      total: count(),
    })
    .from(actionNumbers)
    .groupBy(actionNumbers.actionId);

  const totals = await db.select({
    actionId: sales.actionId,
    confirmedTotal: sum(sales.totalAmount),
  }).from(sales).where(eq(sales.status, "confirmed")).groupBy(sales.actionId);
  const statsByAction = new Map(stats.map((item) => [item.actionId, item.total]));
  const totalsByAction = new Map(totals.map((item) => [item.actionId, Number(item.confirmedTotal ?? 0)]));

  return rows.map((action) => ({
    ...action,
    numberCount: statsByAction.get(action.id) ?? 0,
    confirmedTotal: totalsByAction.get(action.id) ?? 0,
  }));
}

export async function findActionBySlug(slug: string) {
  const [action] = await db.select({ id: actions.id })
    .from(actions)
    .where(eq(actions.slug, slug))
    .limit(1);
  return action ?? null;
}
