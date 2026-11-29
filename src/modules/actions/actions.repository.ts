import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, sales } from "@/db/schema";

export async function findPublicActionBySlug(slug: string) {
  const [action] = await db
    .select({
      id: actions.id,
      slug: actions.slug,
      name: actions.name,
      description: actions.description,
      prizeDescription: actions.prizeDescription,
      imageUrl: actions.imageUrl,
      startNumber: actions.startNumber,
      endNumber: actions.endNumber,
      unitPrice: actions.unitPrice,
      pixKey: actions.pixKey,
      pixHolderName: actions.pixHolderName,
      drawDate: actions.drawDate,
      notes: actions.notes,
      status: actions.status,
    })
    .from(actions)
    .where(eq(actions.slug, slug))
    .limit(1);

  if (!action) return null;

  const [numberStats] = await db
    .select({
      total: count(),
      available: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'available')`.mapWith(Number),
      sold: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'sold')`.mapWith(Number),
      blocked: sql<number>`count(*) FILTER (WHERE ${actionNumbers.status} = 'blocked')`.mapWith(Number),
    })
    .from(actionNumbers)
    .where(eq(actionNumbers.actionId, action.id));

  const [confirmedSales] = await db
    .select({ count: count() })
    .from(sales)
    .where(and(eq(sales.actionId, action.id), eq(sales.status, "confirmed")));

  return {
    ...action,
    numbers: {
      total: numberStats.total,
      available: numberStats.available,
      sold: numberStats.sold,
      blocked: numberStats.blocked,
    },
    confirmedSalesCount: confirmedSales.count,
  };
}
