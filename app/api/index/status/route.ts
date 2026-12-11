import { NextResponse } from "next/server";
import { Pinecone } from "@pinecone-database/pinecone";
import { parseRepo } from "@/lib/services/github";

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get("eventId");
    const repoInput = searchParams.get("repo");

    // 1. Check local Inngest Dev Server if eventId is provided
    if (eventId && process.env.INNGEST_DEV === "1") {
      try {
        const inngestRes = await fetch(
          `http://127.0.0.1:8288/v1/events/${eventId}/runs`,
          { cache: "no-store" }
        );
        if (inngestRes.ok) {
          const payload = await inngestRes.json();
          const run = payload?.data?.[0];
          if (run) {
            return NextResponse.json({
              status: run.status, // "Running" | "Completed" | "Failed" | "Cancelled"
              output: run.output ?? null,
              source: "inngest",
            });
          }
        }
      } catch {
        // Fall through to Pinecone check if Inngest dev API is unreachable
      }
    }

    // 2. Check Pinecone namespace stats
    if (repoInput) {
      const { repoKey } = parseRepo(repoInput);
      const namespace = repoKey.replace("/", "-");
      const indexName = process.env.PINECONE_INDEX || "git-wiki";
      const stats = await pc.index({ name: indexName }).describeIndexStats();
      const recordCount = stats.namespaces?.[namespace]?.recordCount ?? 0;

      return NextResponse.json({
        status: recordCount > 0 ? "Completed" : "Running",
        recordCount,
        namespace,
        source: "pinecone",
      });
    }

    return NextResponse.json({ status: "Running", source: "unknown" });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to check indexing status" },
      { status: 500 }
    );
  }
}