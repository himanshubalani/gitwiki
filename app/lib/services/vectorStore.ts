import { createHash } from "node:crypto";
import { OpenAIEmbeddings } from "@langchain/openai";
import { Pinecone } from "@pinecone-database/pinecone";
import type { Document } from "@langchain/core/documents";

const embeddings = new OpenAIEmbeddings({ model: "text-embedding-3-small" });

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

const UPSERT_BATCH_SIZE = 100;
const DEFAULT_TOP_K = 5;

export interface SearchDocument {
  pageContent: string;
  metadata: {
    path?: string;
    repo?: string;
  };
  score?: number;
}

function repoToNamespace(repo: string): string {
  return repo.replace("/", "-");
}

function getIndex(namespace: string) {
  const indexName = process.env.PINECONE_INDEX || "git-wiki";
  return pc.index({ name: indexName }).namespace(namespace);
}

function normalizeDocuments(documents: Document[]) {
  return documents
    .map((doc) => ({
      pageContent: typeof doc.pageContent === "string" ? doc.pageContent : "",
      metadata: doc.metadata ?? {},
    }))
    .filter((doc) => doc.pageContent.trim().length > 0);
}

function buildRecordId(
  repo: string,
  metadata: Record<string, unknown>,
  content: string
): string {
  return createHash("sha256")
    .update(`${repo}:${metadata.path ?? ""}:${content}`)
    .digest("hex");
}

export async function saveChunks(repo: string, documents: Document[]) {
  const chunks = normalizeDocuments(documents);

  if (!chunks.length) {
    return { saved: false, chunkCount: 0 };
  }

  const namespace = repoToNamespace(repo);
  const index = getIndex(namespace);
  const texts = chunks.map((doc) => doc.pageContent);
  const vectors = await embeddings.embedDocuments(texts);

  const records = chunks.map((doc, i) => ({
    id: buildRecordId(repo, doc.metadata, doc.pageContent),
    values: vectors[i],
    metadata: {
      text: doc.pageContent,
      path: String(doc.metadata.path ?? ""),
      repo: String(doc.metadata.repo ?? repo),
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
  const vector = await embeddings.embedQuery(question);

  const response = await index.query({
    vector,
    topK,
    includeMetadata: true,
  });

  return (response.matches ?? [])
    .map(toSearchDocument)
    .filter((doc) => doc.pageContent.trim().length > 0);
}