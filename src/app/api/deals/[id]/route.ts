import { NextRequest, NextResponse } from "next/server";
import { getDealPosts } from "@/lib/rfd";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const topicId = Number(id);
    if (!Number.isFinite(topicId) || topicId <= 0) {
      return NextResponse.json({ error: "Invalid topic ID" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || "1") || 1;
    const includeTopic = searchParams.get("includeTopic") === "1";
    const query = searchParams.get("q") || "";

    const data = await getDealPosts(topicId, page, { includeTopic, query });
    const cacheControl = query.trim()
      ? "public, s-maxage=180, stale-while-revalidate=600"
      : "public, s-maxage=60, stale-while-revalidate=180";

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": cacheControl,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch thread posts";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
