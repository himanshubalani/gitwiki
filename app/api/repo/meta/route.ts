import { NextResponse } from "next/server";
import { parseRepo, fetchRepoMeta } from "@/lib/services/github";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const { allowed, retryAfterSec } = checkRateLimit(
      `meta:${ip}`,
      20,
      5 * 60 * 1000
    );

    if (!allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Try again in ${retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    const body = await req.json();
    const repoInput = body?.repo;
    const branch = typeof body?.branch === "string" ? body.branch : undefined;
    const githubToken =
      typeof body?.githubToken === "string" && body.githubToken.trim()
        ? body.githubToken.trim()
        : undefined;

    if (!repoInput || typeof repoInput !== "string") {
      return NextResponse.json(
        { error: "Repository URL or owner/repo is required" },
        { status: 400 }
      );
    }

    const { owner, repo } = parseRepo(repoInput);
    const meta = await fetchRepoMeta(githubToken, owner, repo, branch);

    return NextResponse.json(meta, { status: 200 });
  } catch (err: any) {
    console.error("[API] Repo meta error:", err.message);
    return NextResponse.json(
      { error: err.message || "Failed to fetch repository metadata" },
      { status: 400 }
    );
  }
}