import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { adminInvites, adminUsers } from "@/db/schema";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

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
    return originUrl.origin === new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });
  }

  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (admin.role !== "owner") return NextResponse.json({ error: "Somente Owners podem convidar usuários." }, { status: 403 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
    const input = body as Record<string, unknown>;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim() : "";
    const role = input.role === "admin" ? "admin" : input.role === "owner" ? "owner" : null;

    if (!name || name.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !role) {
      return NextResponse.json({ error: "Informe nome, e-mail e perfil válidos." }, { status: 400 });
    }

    const emailNormalized = email.toLowerCase();
    const [existingUser] = await db.select({ id: adminUsers.id })
      .from(adminUsers).where(eq(adminUsers.emailNormalized, emailNormalized)).limit(1);
    if (existingUser) return NextResponse.json({ error: "Já existe um usuário cadastrado com esse e-mail." }, { status: 409 });

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      await tx.delete(adminInvites).where(and(
        eq(adminInvites.emailNormalized, emailNormalized),
        isNull(adminInvites.acceptedAt),
      ));
      await tx.insert(adminInvites).values({
        name,
        email,
        emailNormalized,
        role,
        tokenHash,
        expiresAt,
        createdByAdminId: admin.id,
      });
    });

    const configuredUrl = process.env.APP_URL?.trim();
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host");
    const protocol = forwardedProto || new URL(request.url).protocol.replace(":", "");
    const baseUrl = configuredUrl ? new URL(configuredUrl).origin : host ? `${protocol}://${host}` : new URL(request.url).origin;
    const inviteUrl = new URL(`/invite/accept?token=${encodeURIComponent(token)}`, baseUrl).toString();

    return NextResponse.json({
      data: { inviteUrl, email, role, expiresAt: expiresAt.toISOString() },
    }, { status: 201 });
  } catch (error) {
    console.error("Admin invitation creation failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Não foi possível criar o convite." }, { status: 500 });
  }
}
