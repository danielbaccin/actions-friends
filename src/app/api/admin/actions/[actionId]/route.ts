import { NextResponse } from "next/server";
import { count, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actionResults, actions, auditLogs, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ actionId: string }> };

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

export async function PUT(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const { actionId } = await context.params;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const prizeDescription = typeof input.prizeDescription === "string" ? input.prizeDescription.trim() : "";
    const description = typeof input.description === "string" ? input.description.trim() : null;
    const imageUrl = typeof input.imageUrl === "string" && input.imageUrl.trim() ? input.imageUrl.trim() : null;
    const pixKey = typeof input.pixKey === "string" ? input.pixKey.trim() : null;
    const pixHolderName = typeof input.pixHolderName === "string" ? input.pixHolderName.trim() : null;
    const notes = typeof input.notes === "string" ? input.notes.trim() : null;
    const startNumber = input.startNumber;
    const endNumber = input.endNumber;
    const unitPrice = input.unitPrice;
    const drawDateValue = input.drawDate;

    if (
      !name || name.length > 160 || !prizeDescription || prizeDescription.length > 2000 ||
      (description?.length ?? 0) > 5000 || (imageUrl && imageUrl.length > 2048) ||
      (pixKey?.length ?? 0) > 500 || (pixHolderName?.length ?? 0) > 160 ||
      (notes?.length ?? 0) > 5000 ||
      !Number.isSafeInteger(startNumber) || (startNumber as number) < 0 ||
      !Number.isSafeInteger(endNumber) || (endNumber as number) < (startNumber as number) ||
      (endNumber as number) - (startNumber as number) + 1 > 100000 ||
      typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice > 1000000 ||
      (drawDateValue !== null && drawDateValue !== undefined &&
        (typeof drawDateValue !== "string" || Number.isNaN(Date.parse(drawDateValue))))
    ) {
      return NextResponse.json({ error: "Confira os dados informados e tente novamente." }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      const [current] = await tx.select({
        id: actions.id, status: actions.status,
        startNumber: actions.startNumber, endNumber: actions.endNumber,
        unitPrice: actions.unitPrice,
      }).from(actions).where(eq(actions.id, actionId)).for("update").limit(1);

      if (!current) return { error: "Ação não encontrada.", status: 404 };
      if (current.status !== "draft" && current.status !== "active") {
        return { error: "Ações encerradas ou canceladas não podem ser editadas.", status: 409 };
      }

      const isDraft = current.status === "draft";
      const rangeChanged = current.startNumber !== startNumber || current.endNumber !== endNumber;
      const priceChanged = Number(current.unitPrice) !== unitPrice;

      if (!isDraft && (rangeChanged || priceChanged)) {
        return { error: "Em ações ativas, a faixa de números e o valor por número não podem ser alterados.", status: 409 };
      }

      if (isDraft && (rangeChanged || priceChanged)) {
        const [{ totalSales }] = await tx.select({ totalSales: count() })
          .from(sales).where(eq(sales.actionId, actionId));
        if (totalSales > 0) {
          return { error: "Não é possível alterar faixa ou preço porque já existem vendas vinculadas à ação.", status: 409 };
        }
      }

      if (isDraft && rangeChanged) {
        await tx.delete(actionNumbers).where(eq(actionNumbers.actionId, actionId));
        await tx.execute(sql`
          INSERT INTO action_numbers (action_id, number)
          SELECT ${actionId}::uuid, number_value
          FROM generate_series(${startNumber as number}, ${endNumber as number}) AS series(number_value)
        `);
      }

      const [updated] = await tx.update(actions).set({
        name, description, prizeDescription, imageUrl,
        ...(isDraft ? {
          startNumber: startNumber as number,
          endNumber: endNumber as number,
          unitPrice: unitPrice.toFixed(2),
        } : {}),
        pixKey, pixHolderName,
        drawDate: drawDateValue ? new Date(drawDateValue as string) : null,
        notes, updatedAt: new Date(),
      }).where(eq(actions.id, actionId)).returning({
        id: actions.id, slug: actions.slug, status: actions.status,
      });

      await tx.insert(auditLogs).values({
        actionId,
        eventType: "action.updated",
        description: isDraft ? "Ação editada enquanto estava em rascunho." : "Informações permitidas da ação ativa foram atualizadas.",
        metadata: { adminId: admin.id, rangeChanged, priceChanged },
      });

      return { data: updated };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("Admin action update failed:", error);
    return NextResponse.json({ error: "Não foi possível atualizar a ação." }, { status: 500 });
  }
}


export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (admin.role !== "owner") {
    return NextResponse.json({ error: "Somente o Owner pode excluir ações." }, { status: 403 });
  }

  const { actionId } = await context.params;
  try {
    const result = await db.transaction(async (tx) => {
      const [action] = await tx.select({
        id: actions.id, name: actions.name,
      }).from(actions).where(eq(actions.id, actionId)).for("update").limit(1);
      if (!action) return { error: "Ação não encontrada.", status: 404 };

      const [{ totalSales }] = await tx.select({ totalSales: count() })
        .from(sales).where(eq(sales.actionId, actionId));
      if (totalSales > 0) {
        return { error: "Esta ação possui vendas registradas e não pode ser excluída. Para preservar o histórico, mantenha-a no sistema.", status: 409 };
      }

      await tx.delete(actionResults).where(eq(actionResults.actionId, actionId));
      await tx.delete(actionNumbers).where(eq(actionNumbers.actionId, actionId));
      await tx.delete(auditLogs).where(eq(auditLogs.actionId, actionId));
      await tx.delete(actions).where(eq(actions.id, actionId));
      return { data: { id: action.id, name: action.name } };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("Admin action deletion failed:", error);
    return NextResponse.json({ error: "Não foi possível excluir a ação." }, { status: 500 });
  }
}
