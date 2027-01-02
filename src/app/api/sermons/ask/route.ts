import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { cleanQuestion } from "@/lib/meaning-search";
import { MeaningSearchError } from "@/lib/meaning-search-api";
import { SermonAnswerError } from "@/lib/sermon-answers-api";
import { askSermonsAvailable, askTheSermons } from "@/lib/sermon-answers-query";

/** Two calls to the model, the second writing an answer; each allowed one retry. */
export const maxDuration = 120;

/**
 * An answer from the church's sermons. A POST, not a GET, for the reason
 * search by meaning's is: a fresh question costs the church money and counts
 * against a limit, and a link preview or a crawler must spend neither.
 * Signed-in members only, so the limits have somebody to count against.
 */
export async function POST(request: NextRequest) {
  try {
    if (!(await askSermonsAvailable())) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to ask the sermons." }, { status: 401 });
    const body = (await request.json().catch(() => null)) as { question?: unknown } | null;
    const cleaned = cleanQuestion(body?.question);
    if ("problem" in cleaned) return NextResponse.json({ error: cleaned.problem }, { status: 400 });
    const { answer } = await askTheSermons(cleaned.question, user.id);
    return NextResponse.json(answer, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof SermonAnswerError && error.refused) {
      console.error(`[ask-sermons] ${error.message}`);
      return NextResponse.json(
        {
          error:
            "That's a question to ask a person rather than this page. A pastor at the church would be glad to talk it through with you.",
        },
        { status: 422 },
      );
    }
    if (error instanceof SermonAnswerError || error instanceof MeaningSearchError) {
      console.error(`[ask-sermons] ${error.message}`);
      return NextResponse.json({ error: "Asking the sermons isn't working just now. Try again later." }, { status: 503 });
    }
    return errorResponse(error);
  }
}
