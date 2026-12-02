import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actions, auditLogs, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ saleId: string }> };

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host");
    const protocol = forwardedProto || new URL(request.url).protocol.replace(":", "");
    if (!host || !protocol) return false;
    return originUrl.origin === new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (admin.role !== "owner") {
    return NextResponse.json({ error: "Somente o Owner pode excluir vendas." }, { status: 403 });
  }

  const { saleId } = await context.params;
  try {
    const result = await db.transaction(async (tx) => {
      const [saleReference] = await tx.select({
        actionId: sales.actionId,
      }).from(sales).where(eq(sales.id, saleId)).limit(1);
      if (!saleReference) return { error: "Venda não encontrada.", status: 404 };

      // Use the same action lock as sale registration and draw operations.
      const [action] = await tx.select({
        id: actions.id,
        name: actions.name,
        status: actions.status,
      }).from(actions).where(eq(actions.id, saleReference.actionId)).for("update").limit(1);
      if (!action) return { error: "Ação não encontrada.", status: 404 };
      if (action.status !== "active") {
        return { error: "Somente vendas de ações ativas podem ser excluídas.", status: 409 };
      }

      const [sale] = await tx.select({
        id: sales.id,
        participantId: sales.participantId,
        participantName: (await import("@/db/schema")).participants.name,
        quantity: sales.quantity,
        totalAmount: sales.totalAmount,
        status: sales.status,
      }).from(sales)
        .innerJoin((await import("@/db/schema")).participants, eq(sales.participantId, (await import("@/db/schema")).participants.id))
        .where(and(eq(sales.id, saleId), eq(sales.actionId, action.id)))
        .for("update")
        .limit(1);
      if (!sale) return { error: "Venda não encontrada.", status: 404 };

      const numbers = await tx.select({ number: actionNumbers.number })
        .from(actionNumbers).where(eq(actionNumbers.saleId, saleId));
      if (numbers.length !== sale.quantity) {
        throw new Error("A quantidade de números vinculados à venda não confere.");
      }

      await tx.update(actionNumbers)
        .set({ status: "available", saleId: null })
        .where(eq(actionNumbers.saleId, saleId));

      // Preserve the historical audit record without retaining a FK to the deleted sale.
      await tx.update(auditLogs).set({ saleId: null })
        .where(eq(auditLogs.saleId, saleId));
      await tx.delete(sales).where(eq(sales.id, saleId));

      await tx.insert(auditLogs).values({
        actionId: action.id,
        eventType: "sale.deleted",
        description: "Sale deleted by an Owner; its numbers were returned to the available pool.",
        metadata: {
          adminId: admin.id,
          saleId,
          participantId: sale.participantId,
          participantName: sale.participantName,
          quantity: sale.quantity,
          totalAmount: sale.totalAmount,
          status: sale.status,
          numbers: numbers.map((item) => item.number).sort((a, b) => a - b),
        },
      });

      return { data: { saleId, releasedNumbers: numbers.map((item) => item.number) } };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("Admin sale deletion failed:", error);
    return NextResponse.json({ error: "Não foi possível excluir a venda." }, { status: 500 });
  }
}
