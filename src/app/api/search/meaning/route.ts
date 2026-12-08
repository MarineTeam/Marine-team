import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { cleanQuestion } from "@/lib/meaning-search";
import { MeaningSearchError } from "@/lib/meaning-search-api";
import { meaningSearchAvailable, searchByMeaning } from "@/lib/meaning-search-query";

/** Two calls to the model, each allowed a retry; well over what a search should take, under what a person will wait. */
export const maxDuration = 60;

/**
 * Moments in sermons that speak to a question. A POST, not a GET, because
 * a fresh search costs the church money and counts against a limit: a link
 * preview or a crawler following a URL must not be able to spend either.
 *
 * Signed-in members only, for the same reason — the limits need somebody
 * to count against.
 */
export async function POST(request: NextRequest) {
  try {
    if (!(await meaningSearchAvailable())) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to search sermons by meaning." }, { status: 401 });
    const body = (await request.json().catch(() => null)) as { question?: unknown } | null;
    const cleaned = cleanQuestion(body?.question);
    if ("problem" in cleaned) return NextResponse.json({ error: cleaned.problem }, { status: 400 });
    return NextResponse.json(await searchByMeaning(cleaned.question, user.id));
  } catch (error) {
    if (error instanceof MeaningSearchError) {
      console.error(`[meaning-search] ${error.message}`);
      return NextResponse.json(
        { error: "Search by meaning isn't working just now. The ordinary search still is." },
        { status: 503 },
      );
    }
    return errorResponse(error);
  }
}
