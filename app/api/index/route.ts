import { NextResponse } from "next/server";
import { inngest } from "@/lib/inngest";
import { parseRepo } from "@/lib/services/github";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const repoInput = body?.repo;

    if (!repoInput || typeof repoInput !== "string") {
      return NextResponse.json(
        { error: "Repository URL or owner/repo is required" },
        { status: 400 }
      );
    }

    const githubToken = body?.githubToken || process.env.GITHUB_TOKEN;
    const { owner, repo, repoKey } = parseRepo(repoInput);

    // Log safely without printing the raw token
    console.log("[API] Repo indexing request received:", {
      repoKey,
      githubTokenProvided: Boolean(githubToken),
    });

    const { ids } = await inngest.send({
      name: "repo/index.requested",
      data: { githubToken, owner, repo, repoKey },
    });

    return NextResponse.json({
      status: "queued",
      repo: repoKey,
      eventId: ids?.[0] ?? null,
    });
  } catch (err: any) {
    console.error("[API] Index route error:", err.message);
    return NextResponse.json(
      { error: err.message || "Failed to queue repo indexing" },
      { status: 400 }
    );
  }
}