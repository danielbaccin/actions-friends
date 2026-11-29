import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actions } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import { listAdminActions } from "@/modules/actions/actions.admin.repository";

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

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const data = await listAdminActions();
    return NextResponse.json({ data });
  } catch (error) {
    console.error("Admin action listing failed:", error);
    return NextResponse.json({ error: "Unable to load actions" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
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
    const status = input.status;

    if (
      !name || name.length > 160 ||
      !prizeDescription || prizeDescription.length > 2000 ||
      (description?.length ?? 0) > 5000 ||
      (imageUrl && imageUrl.length > 2048) ||
      (pixKey?.length ?? 0) > 500 ||
      (pixHolderName?.length ?? 0) > 160 ||
      (notes?.length ?? 0) > 5000 ||
      !Number.isSafeInteger(startNumber) || (startNumber as number) < 0 ||
      !Number.isSafeInteger(endNumber) || (endNumber as number) < (startNumber as number) ||
      (endNumber as number) - (startNumber as number) + 1 > 100000 ||
      typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice > 1000000 ||
      (status !== "draft" && status !== "active") ||
      (drawDateValue !== null && drawDateValue !== undefined &&
        (typeof drawDateValue !== "string" || Number.isNaN(Date.parse(drawDateValue))))
    ) {
      return NextResponse.json({ error: "Please check the action details and try again." }, { status: 400 });
    }

    const baseSlug = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100) || "acao";

    let slug = baseSlug;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = randomBytes(3).toString("hex");
      slug = `${baseSlug}-${suffix}`;
      const [existing] = await db.select({ id: actions.id })
        .from(actions)
        .where(eq(actions.slug, slug))
        .limit(1);
      if (!existing) break;
      if (attempt === 4) throw new Error("Unable to generate a unique action URL");
    }

    const [created] = await db.insert(actions).values({
      slug,
      name,
      prizeDescription,
      description,
      imageUrl,
      startNumber: startNumber as number,
      endNumber: endNumber as number,
      unitPrice: unitPrice.toFixed(2),
      pixKey,
      pixHolderName,
      notes,
      drawDate: drawDateValue ? new Date(drawDateValue as string) : null,
      status,
    }).returning({
      id: actions.id,
      slug: actions.slug,
      name: actions.name,
      status: actions.status,
      startNumber: actions.startNumber,
      endNumber: actions.endNumber,
      unitPrice: actions.unitPrice,
    });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    console.error("Admin action creation failed:", error);
    return NextResponse.json({ error: "Unable to create action" }, { status: 500 });
  }
}
