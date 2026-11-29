import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/modules/auth/auth.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ data: admin });
  } catch (error) {
    console.error("Admin session lookup failed:", error);
    return NextResponse.json({ error: "Unable to validate session" }, { status: 500 });
  }
}
