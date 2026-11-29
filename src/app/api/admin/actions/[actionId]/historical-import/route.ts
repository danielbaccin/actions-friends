import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import { HistoricalImportError, importHistoricalSales } from "@/modules/sales/historical-import.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
    const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || new URL(request.url).protocol.replace(":", "");
    return !!host && originUrl.origin === new URL(`${protocol}://${host}`).origin;
  } catch { return false; }
}

export async function POST(request: Request, { params }: { params: Promise<{ actionId: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Origem da requisição inválida." }, { status: 403 });
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (admin.role !== "owner") return NextResponse.json({ error: "Somente o Owner pode importar registros históricos." }, { status: 403 });

  try {
    const { actionId } = await params;
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !Array.isArray((body as { buyers?: unknown }).buyers)) {
      return NextResponse.json({ error: "Formato de importação inválido." }, { status: 400 });
    }
    const result = await importHistoricalSales(actionId, (body as { buyers: { name: string; numbers: number[] }[] }).buyers, admin.id);
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof HistoricalImportError) {
      const status = error.code === "ACTION_NOT_FOUND" ? 404 :
        error.code === "ACTION_NOT_ACTIVE" || error.code === "NUMBERS_UNAVAILABLE" || error.code === "ALREADY_IMPORTED" ? 409 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("Historical import failed:", error);
    return NextResponse.json({ error: "Não foi possível concluir a importação histórica." }, { status: 500 });
  }
}
