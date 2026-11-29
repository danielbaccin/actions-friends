import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actionResults, actions, auditLogs, participants, sales } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ actionId: string }> };

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const { actionId } = await context.params;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const input = body as Record<string, unknown>;

    if (input.operation === "close") {
      const result = await db.transaction(async (tx) => {
        const [action] = await tx.select({ id: actions.id, status: actions.status })
          .from(actions).where(eq(actions.id, actionId)).for("update").limit(1);
        if (!action) return { error: "Ação não encontrada.", status: 404 };
        if (action.status !== "active") return { error: "Somente ações ativas podem ser encerradas.", status: 409 };
        await tx.update(actions).set({ status: "closed", updatedAt: new Date() }).where(eq(actions.id, actionId));
        await tx.insert(auditLogs).values({
          actionId, eventType: "action.closed",
          description: "Action closed by an administrator",
          metadata: { adminId: admin.id },
        });
        return { data: { status: "closed" } };
      });
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
      return NextResponse.json({ data: result.data }, { status: 200 });
    }

    if (input.operation === "result") {
      const winningNumber = input.winningNumber;
      const drawReference = typeof input.drawReference === "string" ? input.drawReference.trim() : "";
      const notes = typeof input.notes === "string" ? input.notes.trim() : "";
      if (!Number.isSafeInteger(winningNumber) || (drawReference.length > 500) || notes.length > 2000) {
        return NextResponse.json({ error: "Informe um número válido e confira os campos." }, { status: 400 });
      }
      const result = await db.transaction(async (tx) => {
        const [action] = await tx.select({ id: actions.id, status: actions.status })
          .from(actions).where(eq(actions.id, actionId)).for("update").limit(1);
        if (!action) return { error: "Ação não encontrada.", status: 404 };
        if (action.status !== "closed") return { error: "Encerre a ação antes de publicar o resultado.", status: 409 };

        const [winner] = await tx.select({
          participantId: participants.id,
          participantName: participants.name,
        }).from(actionNumbers)
          .innerJoin(sales, and(eq(actionNumbers.saleId, sales.id), eq(sales.status, "confirmed")))
          .innerJoin(participants, eq(sales.participantId, participants.id))
          .where(and(
            eq(actionNumbers.actionId, actionId),
            eq(actionNumbers.number, winningNumber as number),
            eq(actionNumbers.status, "sold"),
          )).limit(1);
        if (!winner) return { error: "Esse número não foi vendido e confirmado nesta ação.", status: 400 };

        const [existing] = await tx.select({ id: actionResults.id })
          .from(actionResults).where(eq(actionResults.actionId, actionId)).limit(1);
        if (existing) return { error: "O resultado desta ação já foi publicado.", status: 409 };

        await tx.insert(actionResults).values({
          actionId,
          winningNumber: winningNumber as number,
          winnerParticipantId: winner.participantId,
          drawReference: drawReference || null,
          notes: notes || null,
          drawDate: new Date(),
        });
        await tx.insert(auditLogs).values({
          actionId, eventType: "action.result_published",
          description: "Action result published by an administrator",
          metadata: { adminId: admin.id, winningNumber, winnerParticipantId: winner.participantId },
        });
        return { data: { winningNumber, winnerName: winner.participantName } };
      });
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
      return NextResponse.json({ data: result.data }, { status: 201 });
    }

    return NextResponse.json({ error: "Operação não reconhecida." }, { status: 400 });
  } catch (error) {
    console.error("Action operation failed:", error);
    return NextResponse.json({ error: "Não foi possível atualizar a ação." }, { status: 500 });
  }
}
