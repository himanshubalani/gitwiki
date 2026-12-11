import { NextResponse } from "next/server";
import { inngest } from "@/lib/inngest";
import { parseRepo } from "@/lib/services/github";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const { allowed, retryAfterSec } = checkRateLimit(
      `index:${ip}`,
      5,
      10 * 60 * 1000
    );

    if (!allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Try again in ${retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    const body = await req.json();
    const repoInput = body?.repo;
    const ref =
      typeof body?.ref === "string" && body.ref.trim()
        ? body.ref.trim().slice(0, 100)
        : undefined;

    if (!repoInput || typeof repoInput !== "string" || repoInput.length > 200) {
      return NextResponse.json(
        { error: "A valid GitHub repository URL or owner/repo is required" },
        { status: 400 }
      );
    }

    const userToken =
      typeof body?.githubToken === "string" && body.githubToken.trim()
        ? body.githubToken.trim()
        : undefined;

    if (process.env.REQUIRE_USER_GITHUB_TOKEN === "true" && !userToken) {
      return NextResponse.json(
        { error: "Please provide a read-only GitHub token to index new repositories." },
        { status: 403 }
      );
    }

    const githubToken = userToken || process.env.GITHUB_TOKEN;
    const { owner, repo, repoKey } = parseRepo(repoInput);

    console.log("[API] Repo indexing request received:", {
      repoKey,
      ref: ref ?? "default_branch",
      githubTokenProvided: Boolean(githubToken),
    });

    const { ids } = await inngest.send({
      name: "repo/index.requested",
      data: { githubToken, owner, repo, repoKey, ref },
    });

    return NextResponse.json({
      status: "queued",
      repo: repoKey,
      ref: ref ?? "default_branch",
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