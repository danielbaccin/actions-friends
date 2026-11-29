import { NextResponse } from "next/server";
import { findPublicActionBySlug } from "@/modules/actions/actions.repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const action = await findPublicActionBySlug(slug);

    if (!action || action.status === "draft") {
      return NextResponse.json(
        { error: "Action not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ data: action });
  } catch (error) {
    console.error("Failed to load public action:", error);
    return NextResponse.json(
      { error: "Unable to load action" },
      { status: 500 },
    );
  }
}
