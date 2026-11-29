import { NextResponse } from "next/server";
import { destroyAdminSession } from "@/modules/auth/auth.service";

export const runtime = "nodejs";

export async function POST() {
  try {
    await destroyAdminSession();
    return NextResponse.json({ data: { success: true } });
  } catch (error) {
    console.error("Admin logout failed:", error);
    return NextResponse.json({ error: "Unable to sign out" }, { status: 500 });
  }
}
