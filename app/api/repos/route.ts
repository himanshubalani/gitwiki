import { NextResponse } from "next/server";
import { Pinecone } from "@pinecone-database/pinecone";

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

const UNIT_VECTOR = [1, ...new Array(1535).fill(0)];

export interface IndexedRepoSummary {
  repo: string;
  namespace: string;
  recordCount: number;
  commitSha?: string;
  ref?: string;
}

export async function GET() {
  try {
    const indexName = process.env.PINECONE_INDEX || "git-wiki";
    const index = pc.index(indexName);

    const stats = await index.describeIndexStats();

    const namespaces = Object.entries(stats.namespaces ?? {})
      .filter(([, info]) => (info.recordCount ?? 0) > 0)
      .slice(0, 50);

    const repos = await Promise.all(
      namespaces.map(async ([namespace, info]): Promise<IndexedRepoSummary | null> => {
        try {
          const res = await index.namespace(namespace).query({
            vector: UNIT_VECTOR,
            topK: 1,
            includeMetadata: true,
          });

          const meta = res.matches?.[0]?.metadata as
            | Record<string, unknown>
            | undefined;

          const repo =
            typeof meta?.repo === "string" && meta.repo
              ? meta.repo
              : namespace.replace("-", "/");

          return {
            repo,
            namespace,
            recordCount: info.recordCount ?? 0,
            commitSha:
              typeof meta?.commitSha === "string" ? meta.commitSha : undefined,
            ref: typeof meta?.ref === "string" ? meta.ref : undefined,
          };
        } catch {
          return null;
        }
      })
    );

    const validRepos = repos
      .filter((r): r is IndexedRepoSummary => r !== null)
      .sort((a, b) => a.repo.localeCompare(b.repo));

    return NextResponse.json(
      { repos: validRepos },
      {
        headers: {
          "Cache-Control": "s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (err: any) {
    console.error("[API] Repos list error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to list indexed repositories" },
      { status: 500 }
    );
  }
}
