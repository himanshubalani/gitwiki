import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import type { RepoFile } from "./github";

export interface ChunkMetadata {
  path: string;
  repo: string;
  commitSha: string;
  ref: string;
  startLine: number;
  endLine: number;
}

export interface ChunkOptions {
  commitSha: string;
  ref: string;
}

function getLineNumber(text: string, index: number): number {
  let line = 1;
  const limit = Math.min(index, text.length);
  for (let i = 0; i < limit; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

export async function chunkFiles(
  files: RepoFile[],
  repo: string,
  options: ChunkOptions
): Promise<Document<ChunkMetadata>[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 150,
  });

  const documents: Document<ChunkMetadata>[] = [];

  for (const file of files) {
    const normalizedContent = file.content.replace(/\r\n/g, "\n");
    if (!normalizedContent.trim()) continue;

    const chunks = await splitter.splitText(normalizedContent);
    let searchCursor = 0;

    for (const chunkText of chunks) {
      if (!chunkText.trim()) continue;

      let startIdx = normalizedContent.indexOf(chunkText, searchCursor);
      if (startIdx === -1) {
        startIdx = normalizedContent.indexOf(chunkText.trim(), searchCursor);
      }
      if (startIdx === -1) {
        startIdx = searchCursor;
      }

      const endIdx = Math.min(
        normalizedContent.length,
        startIdx + chunkText.length
      );
      const startLine = getLineNumber(normalizedContent, startIdx);
      const endLine = getLineNumber(
        normalizedContent,
        Math.max(startIdx, endIdx - 1)
      );

      documents.push(
        new Document<ChunkMetadata>({
          pageContent: chunkText,
          metadata: {
            path: file.path,
            repo,
            commitSha: options.commitSha,
            ref: options.ref,
            startLine,
            endLine,
          },
        })
      );

      searchCursor = startIdx + 1;
    }
  }

  return documents;
}