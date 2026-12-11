import { NextResponse } from "next/server";
import { parseRepo } from "@/lib/services/github";
import { askQuestion } from "@/lib/services/rag";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const { allowed, retryAfterSec } = checkRateLimit(
      `chat:${ip}`,
      20,
      5 * 60 * 1000
    );

    if (!allowed) {
      return NextResponse.json(
        { error: `Too many questions. Try again in ${retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    const body = await req.json();
    const { repo, question } = body ?? {};

    if (!repo || typeof repo !== "string" || !question || typeof question !== "string") {
      return NextResponse.json(
        { error: "repo and question are required" },
        { status: 400 }
      );
    }

    if (question.trim().length > 1000) {
      return NextResponse.json(
        { error: "Question must be 1000 characters or fewer" },
        { status: 400 }
      );
    }

    const { repoKey } = parseRepo(repo);
    const result = await askQuestion(repoKey, question.trim());

    return NextResponse.json({
      repo: repoKey,
      question: question.trim(),
      status: "completed",
      answer: result.answer,
      sources: result.sources,
      commitSha: result.commitSha,
      ref: result.ref,
    });
  } catch (err: any) {
    console.error("[API] Chat route error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to process chat question" },
      { status: 500 }
    );
  }
}