import OpenAI from "openai";
import { search, type SearchDocument } from "./vectorStore";

const openai = new OpenAI(); // reads OPENAI_API_KEY automatically

export interface RagSource {
  path: string;
  lines: string;
  startLine?: number;
  endLine?: number;
  commitSha?: string;
  ref?: string;
  url?: string;
  snippet: string;
  score?: number;
}

interface PreparedRagContext {
  context: string;
  sources: RagSource[];
  commitSha?: string;
  ref?: string;
}

function formatLinesLabel(startLine?: number, endLine?: number): string {
  if (typeof startLine === "number" && typeof endLine === "number") {
    return startLine === endLine ? `L${startLine}` : `L${startLine}–L${endLine}`;
  }
  return "Indexed Context";
}

function buildGithubBlobUrl(
  repo: string,
  doc: SearchDocument
): string | undefined {
  const path = doc.metadata.path?.replace(/^\/+/, "");
  const commitSha = doc.metadata.commitSha;
  if (!path || !commitSha) return undefined;

  const base = `https://github.com/${repo}/blob/${commitSha}/${path}`;
  if (
    typeof doc.metadata.startLine === "number" &&
    typeof doc.metadata.endLine === "number"
  ) {
    return `${base}#L${doc.metadata.startLine}-L${doc.metadata.endLine}`;
  }
  return base;
}

export function prepareRagContext(
  repo: string,
  _question: string,
  docs: SearchDocument[]
): PreparedRagContext {
  const seen = new Set<string>();
  const uniqueDocs: SearchDocument[] = [];
  const sources: RagSource[] = [];

  for (const doc of docs) {
    const path = doc.metadata.path;
    if (!path) continue;

    const dedupeKey = `${path}:${doc.metadata.startLine ?? ""}:${doc.metadata.endLine ?? ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    uniqueDocs.push(doc);
    sources.push({
      path,
      lines: formatLinesLabel(doc.metadata.startLine, doc.metadata.endLine),
      startLine: doc.metadata.startLine,
      endLine: doc.metadata.endLine,
      commitSha: doc.metadata.commitSha,
      ref: doc.metadata.ref,
      url: buildGithubBlobUrl(repo, doc),
      snippet: doc.pageContent,
      score: doc.score,
    });
  }

  const context = uniqueDocs
    .map((doc) => {
      const path = doc.metadata.path || "unknown";
      const lines = formatLinesLabel(doc.metadata.startLine, doc.metadata.endLine);
      return `File: ${path} (${lines})\n${doc.pageContent}`;
    })
    .join("\n\n---\n\n");

  return {
    context,
    sources,
    commitSha: uniqueDocs[0]?.metadata.commitSha,
    ref: uniqueDocs[0]?.metadata.ref,
  };
}

// ── Streaming (used by /api/chat) ─────────────────────────────────────────────

export interface StreamQuestionResult {
  empty: true;
  sources: RagSource[];
  commitSha: undefined;
  ref: undefined;
  stream: null;
}

export interface StreamQuestionResultFull {
  empty: false;
  sources: RagSource[];
  commitSha: string | undefined;
  ref: string | undefined;
  stream: AsyncIterable<OpenAI.Responses.ResponseStreamEvent>;
}

export async function streamQuestion(
  repo: string,
  question: string,
  topK = 5
): Promise<StreamQuestionResult | StreamQuestionResultFull> {
  console.log("[RAG] Searching repo vector store:", { repo, question, topK });
  const docs = await search(repo, question, topK);

  if (!docs.length) {
    return {
      empty: true,
      sources: [],
      commitSha: undefined,
      ref: undefined,
      stream: null,
    };
  }

  const prepared = prepareRagContext(repo, question, docs);

  const stream = await openai.responses.create({
    model: "gpt-5.6-luna",
    max_output_tokens: 2048,
    instructions: `You are a concise technical assistant answering questions about the "${repo}" codebase. Answer strictly using the provided repository context. Cite sources inline using [path:lines] (for example [app/api/chat/route.ts:L12–L38]). If the context does not contain the answer, say so clearly.`,
    input: `${prepared.context}\n\nQuestion: ${question}`,
    stream: true,
  });

  return {
    empty: false,
    sources: prepared.sources,
    commitSha: prepared.commitSha,
    ref: prepared.ref,
    stream,
  };
}
