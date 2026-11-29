import { createHash } from "node:crypto";
import argon2 from "argon2";
import { NextResponse } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { adminInvites, adminUsers } from "@/db/schema";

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
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Origem da solicitação inválida." }, { status: 403 });

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
    const input = body as Record<string, unknown>;
    const token = typeof input.token === "string" ? input.token : "";
    const password = typeof input.password === "string" ? input.password : "";

    if (token.length < 32 || token.length > 128 || password.length < 12 || password.length > 256) {
      return NextResponse.json({ error: "O link é inválido ou a senha não atende aos requisitos." }, { status: 400 });
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    const result = await db.transaction(async (tx) => {
      const [invite] = await tx.select().from(adminInvites)
        .where(and(
          eq(adminInvites.tokenHash, tokenHash),
          gt(adminInvites.expiresAt, new Date()),
          isNull(adminInvites.acceptedAt),
        ))
        .for("update")
        .limit(1);

      if (!invite) return { error: "Este convite é inválido, expirou ou já foi utilizado.", status: 410 };

      const [existingUser] = await tx.select({ id: adminUsers.id })
        .from(adminUsers)
        .where(eq(adminUsers.emailNormalized, invite.emailNormalized))
        .limit(1);
      if (existingUser) return { error: "Já existe um usuário com este e-mail. Solicite um novo convite ao Owner.", status: 409 };

      await tx.insert(adminUsers).values({
        name: invite.name,
        email: invite.email,
        emailNormalized: invite.emailNormalized,
        passwordHash,
        role: invite.role,
        status: "active",
      });

      await tx.update(adminInvites)
        .set({ acceptedAt: new Date() })
        .where(eq(adminInvites.id, invite.id));

      return { success: true };
    });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ data: { accepted: true } });
  } catch (error) {
    console.error("Admin invitation acceptance failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Não foi possível concluir o convite." }, { status: 500 });
  }
}
