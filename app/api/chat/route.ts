import { NextResponse } from "next/server";
import { parseRepo } from "@/lib/services/github";
import { askQuestion } from "@/lib/services/rag";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { repo, question } = body ?? {};

    if (!repo || !question) {
      return NextResponse.json(
        { error: "repo and question are required" },
        { status: 400 }
      );
    }

    const { repoKey } = parseRepo(repo);
    const result = await askQuestion(repoKey, question);

    return NextResponse.json({
      repo: repoKey,
      question,
      status: "completed",
      answer: result.answer,
      sources: result.sources.map((src) => ({
        path: src,
        lines: "Indexed Context",
        snippet: `Source file referenced from vector search: ${src}`,
      })),
    });
  } catch (err: any) {
    console.error("[API] Chat route error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to process chat question" },
      { status: 500 }
    );
  }
}