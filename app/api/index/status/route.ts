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

    // 1. Check Inngest Run Status (Dev Server or Inngest Cloud)
    if (eventId) {
      const isDev = process.env.INNGEST_DEV === "1";
      const baseUrl = isDev
        ? "http://127.0.0.1:8288"
        : process.env.INNGEST_BASE_URL || "https://api.inngest.com";

      // Production requires a Signing Key or API Key in the Authorization header
      const authToken =
        process.env.INNGEST_API_KEY || process.env.INNGEST_SIGNING_KEY;

      if (isDev || authToken) {
        try {
          const headers: Record<string, string> = {};
          if (!isDev && authToken) {
            headers["Authorization"] = `Bearer ${authToken}`;
          }

          const inngestRes = await fetch(
            `${baseUrl}/v1/events/${eventId}/runs`,
            {
              headers,
              cache: "no-store",
            }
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
          // Fall through to Pinecone check if Inngest API is unreachable
        }
      }
    }

    // 2. Fallback: Check Pinecone namespace stats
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
