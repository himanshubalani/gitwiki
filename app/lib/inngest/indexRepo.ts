import { inngest } from "../inngest/client";
import { fetchRepoFiles } from "@/lib/services/github";
import { chunkFiles } from "@/lib/services/chunker";
import { saveChunks } from "@/lib/services/vectorStore";

export const indexRepo = inngest.createFunction(
  { id: "index-repo", triggers: [{ event: "repo/index.requested" }] },
  async ({ event, step }) => {
    const { githubToken, owner, repo } = event.data as {
      githubToken?: string;
      owner: string;
      repo: string;
    };

    const repoName = repo.replace(/\.git$/, "");
    const repoKey = `${owner}/${repoName}`;

    console.log("[Inngest] Starting repo indexing:", {
      repoKey,
      githubTokenProvided: Boolean(githubToken),
    });

    const files = await step.run("fetch-github-files", async () => {
      const fetchedFiles = await fetchRepoFiles(githubToken, owner, repoName);
      console.log("[Inngest] GitHub fetch complete:", {
        repoKey,
        fileCount: fetchedFiles.length,
      });
      return fetchedFiles;
    });

    const documents = await step.run("chunk-files", async () => {
      const chunkedDocs = await chunkFiles(files, repoKey);
      console.log("[Inngest] Chunking complete:", {
        repoKey,
        chunkCount: chunkedDocs.length,
      });
      return chunkedDocs;
    });

    const saveResult = await step.run("save-to-pinecone", async () => {
      const result = await saveChunks(repoKey, documents);
      console.log("[Inngest] Pinecone save complete:", {
        repoKey,
        saved: result.saved,
        chunkCount: result.chunkCount,
      });
      return result;
    });

    return {
      repo: repoKey,
      fileCount: files.length,
      chunkCount: documents.length,
      saved: saveResult.saved,
    };
  }
);