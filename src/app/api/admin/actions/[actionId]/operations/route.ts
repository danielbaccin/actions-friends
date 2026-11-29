import { randomInt } from "node:crypto";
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

  try {
    const originUrl = new URL(origin);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host");
    const protocol = forwardedProto || new URL(request.url).protocol.replace(":", "");

    if (!host || !protocol) return false;
    const expectedOrigin = `${protocol}://${host}`;
    return originUrl.origin === new URL(expectedOrigin).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const { actionId } = await context.params;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || (body as Record<string, unknown>).operation !== "close") {
      return NextResponse.json({ error: "Operação inválida." }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      // Sales registration locks this same action row, so no sale can race with the draw.
      const [action] = await tx.select({ id: actions.id, status: actions.status })
        .from(actions).where(eq(actions.id, actionId)).for("update").limit(1);
      if (!action) return { error: "Ação não encontrada.", status: 404 };
      if (action.status !== "active") return { error: "Somente ações ativas podem ser encerradas.", status: 409 };

      // Pick uniformly from the action's confirmed sold numbers.
      const eligibleNumbers = await tx.select({
        winningNumber: actionNumbers.number,
        participantId: participants.id,
        winnerName: participants.name,
      }).from(actionNumbers)
        .innerJoin(sales, and(eq(actionNumbers.saleId, sales.id), eq(sales.status, "confirmed")))
        .innerJoin(participants, eq(sales.participantId, participants.id))
        .where(and(
          eq(actionNumbers.actionId, actionId),
          eq(actionNumbers.status, "sold"),
        ));

      const winner = eligibleNumbers.length > 0
        ? eligibleNumbers[randomInt(eligibleNumbers.length)]
        : null;

      if (!winner) {
        return { error: "Não há números vendidos e confirmados para realizar o sorteio. A ação continua ativa.", status: 409 };
      }

      const drawDate = new Date();
      await tx.insert(actionResults).values({
        actionId,
        winningNumber: winner.winningNumber,
        winnerParticipantId: winner.participantId,
        drawDate,
        drawReference: "Sorteio realizado pelo Actions Friends",
      });

      await tx.update(actions).set({ status: "closed", updatedAt: drawDate })
        .where(eq(actions.id, actionId));

      await tx.insert(auditLogs).values({
        actionId,
        eventType: "action.closed_and_drawn",
        description: "Action closed and winner drawn by Actions Friends",
        metadata: {
          adminId: admin.id,
          winningNumber: winner.winningNumber,
          winnerParticipantId: winner.participantId,
          drawMethod: "random confirmed sold number",
        },
      });

      return {
        data: {
          status: "closed",
          winningNumber: winner.winningNumber,
          winnerName: winner.winnerName,
          drawDate: drawDate.toISOString(),
          drawReference: "Sorteio realizado pelo Actions Friends",
        },
      };
    });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ data: result.data }, { status: 200 });
  } catch (error) {
    console.error("Action closing and draw failed:", error);
    return NextResponse.json({ error: "Não foi possível encerrar e sortear a ação." }, { status: 500 });
  }
}
