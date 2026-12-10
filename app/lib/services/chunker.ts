import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { Document } from "@langchain/core/documents";
import type { RepoFile } from "./github";

export async function chunkFiles(
  files: RepoFile[],
  repo: string
): Promise<Document[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 150,
  });

  const documents: Document[] = [];

  for (const file of files) {
    const chunks = await splitter.createDocuments(
      [file.content],
      [{ path: file.path, repo }]
    );
    documents.push(...chunks);
  }

  return documents;
}