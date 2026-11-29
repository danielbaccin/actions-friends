import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actions, auditLogs } from "@/db/schema";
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

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const { actionId } = await context.params;
  try {
    const result = await db.transaction(async (tx) => {
      const [action] = await tx.select({
        id: actions.id,
        name: actions.name,
        status: actions.status,
      }).from(actions).where(eq(actions.id, actionId)).for("update").limit(1);

      if (!action) return { error: "Ação não encontrada.", status: 404 };
      if (action.status !== "draft") {
        return { error: "Somente ações em rascunho podem ser publicadas.", status: 409 };
      }

      const [published] = await tx.update(actions)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(actions.id, actionId))
        .returning({ id: actions.id, status: actions.status });

      await tx.insert(auditLogs).values({
        actionId,
        eventType: "action.published",
        description: "Ação publicada no painel administrativo.",
        metadata: { adminId: admin.id, actionName: action.name },
      });

      return { data: published };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ data: result.data });
  } catch (error) {
    console.error("Action publishing failed:", error);
    return NextResponse.json({ error: "Não foi possível publicar a ação." }, { status: 500 });
  }
}
