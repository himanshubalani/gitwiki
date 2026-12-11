import { ChatOpenAI } from "@langchain/openai";
import { search, type SearchDocument } from "./vectorStore";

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

export interface AskQuestionResult {
  answer: string;
  sources: RagSource[];
  commitSha?: string;
  ref?: string;
}

function toText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .join("");
  }
  return String(content ?? "");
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

export async function askQuestion(
  repo: string,
  question: string,
  topK = 5
): Promise<AskQuestionResult> {
  console.log("[RAG] Searching repo vector store:", { repo, question, topK });
  const docs = await search(repo, question, topK);

  if (!docs.length) {
    return {
      answer:
        "No indexed content was found for this repo. Index it first, then try again.",
      sources: [],
    };
  }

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
      const lines = formatLinesLabel(
        doc.metadata.startLine,
        doc.metadata.endLine
      );
      return `File: ${path} (${lines})\n${doc.pageContent}`;
    })
    .join("\n\n---\n\n");

  const llm = new ChatOpenAI({ model: "gpt-5.6-luna" });
  const response = await llm.invoke(
    `You are a concise technical assistant answering questions about the "${repo}" codebase.
Answer strictly using the repository context below. Cite sources inline using [path:lines] (for example [app/api/chat/route.ts:L12–L38]). If the context does not contain the answer, say so clearly.

${context}

Question: ${question}`
  );

  const answer = toText(response.content);

  return {
    answer,
    sources,
    commitSha: uniqueDocs[0]?.metadata.commitSha,
    ref: uniqueDocs[0]?.metadata.ref,
  };
}