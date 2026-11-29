import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actions } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import { listActionSales } from "@/modules/sales/sales.repository";
import { registerConfirmedSale, SaleRegistrationError } from "@/modules/sales/sales.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const actionId = new URL(request.url).searchParams.get("actionId");
  if (!actionId) return NextResponse.json({ error: "actionId is required" }, { status: 400 });

  try {
    const [action] = await db.select({ id: actions.id }).from(actions)
      .where(eq(actions.id, actionId)).limit(1);
    if (!action) return NextResponse.json({ error: "Action not found" }, { status: 404 });
    return NextResponse.json({ data: await listActionSales(actionId) });
  } catch (error) {
    console.error("Sales listing failed:", error);
    return NextResponse.json({ error: "Unable to load sales" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const input = body as Record<string, unknown>;
    const actionId = typeof input.actionId === "string" ? input.actionId : "";
    const participantName = typeof input.participantName === "string" ? input.participantName.trim() : "";
    const participantPhone = typeof input.participantPhone === "string" ? input.participantPhone.trim() : "";
    const quantity = input.quantity;
    const paymentReference = typeof input.paymentReference === "string" ? input.paymentReference : undefined;
    const notes = typeof input.notes === "string" ? input.notes : undefined;

    if (!actionId || !participantName || participantName.length > 160 ||
        !participantPhone || participantPhone.length > 30 ||
        !Number.isSafeInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 10000 ||
        (paymentReference?.length ?? 0) > 500 || (notes?.length ?? 0) > 2000) {
      return NextResponse.json({ error: "Confira os dados do participante e da venda." }, { status: 400 });
    }

    const data = await registerConfirmedSale({
      actionId, participantName, participantPhone,
      quantity: quantity as number, paymentReference, notes,
    });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof SaleRegistrationError) {
      const status = error.code === "ACTION_NOT_FOUND" ? 404 :
        error.code === "ACTION_NOT_ACTIVE" || error.code === "INSUFFICIENT_NUMBERS" ? 409 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("Sale registration failed:", error);
    return NextResponse.json({ error: "Não foi possível registrar a venda." }, { status: 500 });
  }
}
