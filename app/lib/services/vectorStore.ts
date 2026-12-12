import { createHash } from "node:crypto";
import OpenAI from "openai";
import { Pinecone } from "@pinecone-database/pinecone";
import type { Document } from "@langchain/core/documents";
import type { ChunkMetadata } from "./chunker";

const openai = new OpenAI(); // reads OPENAI_API_KEY automatically

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

const UPSERT_BATCH_SIZE = 100;
const DEFAULT_TOP_K = 5;
const EMBEDDING_MODEL = "text-embedding-3-small";

export interface SearchDocument {
  pageContent: string;
  metadata: Partial<ChunkMetadata>;
  score?: number;
}

function repoToNamespace(repo: string): string {
  return repo.replace("/", "-");
}

function getIndex(namespace: string) {
  const indexName = process.env.PINECONE_INDEX || "git-wiki";
  return pc.index(indexName).namespace(namespace);
}

function normalizeDocuments(documents: Document<Partial<ChunkMetadata>>[]) {
  return documents
    .map((doc) => ({
      pageContent: typeof doc.pageContent === "string" ? doc.pageContent : "",
      metadata: doc.metadata ?? {},
    }))
    .filter((doc) => doc.pageContent.trim().length > 0);
}

function buildRecordId(
  repo: string,
  metadata: Partial<ChunkMetadata>,
  content: string
): string {
  return createHash("sha256")
    .update(
      `${repo}:${metadata.commitSha ?? ""}:${metadata.path ?? ""}:${metadata.startLine ?? 0}:${metadata.endLine ?? 0}:${content}`
    )
    .digest("hex");
}

async function clearNamespaceSafely(
  index: ReturnType<typeof getIndex>,
  namespace: string
) {
  try {
    await index.deleteAll();
    console.log("[VectorStore] Cleared stale vectors in namespace:", namespace);
  } catch (err: any) {
    // Pinecone throws 404 when deleting a namespace that doesn't exist yet
    if (err?.status === 404 || err?.message?.includes("404")) {
      return;
    }
    throw err;
  }
}

export async function saveChunks(
  repo: string,
  documents: Document<Partial<ChunkMetadata>>[]
) {
  const chunks = normalizeDocuments(documents);

  if (!chunks.length) {
    return { saved: false, chunkCount: 0 };
  }

  const namespace = repoToNamespace(repo);
  const index = getIndex(namespace);

  // Remove old chunks from prior commits/files before upserting
  await clearNamespaceSafely(index, namespace);

  const texts = chunks.map((doc) => doc.pageContent);

  const embRes = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
  });
  const vectors = embRes.data.map((d) => d.embedding);

  const records = chunks.map((doc, i) => ({
    id: buildRecordId(repo, doc.metadata, doc.pageContent),
    values: vectors[i],
    metadata: {
      text: doc.pageContent,
      path: String(doc.metadata.path ?? ""),
      repo: String(doc.metadata.repo ?? repo),
      commitSha: String(doc.metadata.commitSha ?? ""),
      ref: String(doc.metadata.ref ?? ""),
      startLine: Number(doc.metadata.startLine ?? 1),
      endLine: Number(doc.metadata.endLine ?? 1),
    },
  }));

  for (let i = 0; i < records.length; i += UPSERT_BATCH_SIZE) {
    await index.upsert({
      records: records.slice(i, i + UPSERT_BATCH_SIZE),
    });
  }

  return { saved: true, chunkCount: chunks.length };
}

function toSearchDocument(match: {
  metadata?: Record<string, unknown>;
  score?: number;
}): SearchDocument {
  const metadata = match.metadata ?? {};

  return {
    pageContent: typeof metadata.text === "string" ? metadata.text : "",
    metadata: {
      path: typeof metadata.path === "string" ? metadata.path : undefined,
      repo: typeof metadata.repo === "string" ? metadata.repo : undefined,
      commitSha:
        typeof metadata.commitSha === "string" ? metadata.commitSha : undefined,
      ref: typeof metadata.ref === "string" ? metadata.ref : undefined,
      startLine:
        typeof metadata.startLine === "number" ? metadata.startLine : undefined,
      endLine:
        typeof metadata.endLine === "number" ? metadata.endLine : undefined,
    },
    score: match.score,
  };
}

export async function search(
  repo: string,
  question: string,
  topK = DEFAULT_TOP_K
): Promise<SearchDocument[]> {
  const namespace = repoToNamespace(repo);
  const index = getIndex(namespace);

  const embRes = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: question,
  });
  const vector = embRes.data[0].embedding;

  const response = await index.query({
    vector,
    topK,
    includeMetadata: true,
  });

  return (response.matches ?? [])
    .map(toSearchDocument)
    .filter((doc) => doc.pageContent.trim().length > 0);
}
