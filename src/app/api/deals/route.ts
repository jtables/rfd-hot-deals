import { NextRequest, NextResponse } from "next/server";
import { getHotDeals, SortOption } from "@/lib/rfd";

const VALID_SORTS = new Set<SortOption>(["newest", "hot", "votes", "replies"]);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") || "1") || 1;
    const rawSort = (searchParams.get("sort") || "newest") as SortOption;
    const sort: SortOption = VALID_SORTS.has(rawSort) ? rawSort : "newest";
    const categoryId = Number(searchParams.get("category") || "0") || 0;
    const forumId = Number(searchParams.get("forumId") || "9") || 9;
    const query = searchParams.get("q") || "";
    const keywords = searchParams
      .getAll("kw")
      .map((k) => k.trim())
      .filter(Boolean);
    const hideSticky = searchParams.get("hideSticky") !== "false";

    const data = await getHotDeals({
      page,
      sort,
      categoryId,
      forumId,
      query,
      keywords,
      hideSticky,
    });

    const cacheControl = query.trim()
      ? "public, s-maxage=300, stale-while-revalidate=600"
      : keywords.length > 0
      ? "public, s-maxage=180, stale-while-revalidate=600"
      : "public, s-maxage=60, stale-while-revalidate=180";

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": cacheControl,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch deals";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
