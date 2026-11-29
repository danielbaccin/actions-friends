import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await db.execute(sql`SELECT current_database() AS database, current_user AS user`);
    const row = result.rows[0] as { database: string; user: string } | undefined;

    return NextResponse.json({
      status: "ok",
      database: row?.database,
      user: row?.user,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Database health check failed:", error);
    return NextResponse.json(
      { status: "error", message: "Database connection unavailable" },
      { status: 503 },
    );
  }
}
