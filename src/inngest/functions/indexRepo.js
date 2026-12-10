import { inngest } from "../client.js";
import { fetchRepoFiles } from "../../service/github.js";
import { chunkFiles } from "../../service/chunker.js";
import { saveChunks } from "../../service/vectorStore.js";

export const indexRepo = inngest.createFunction(
  { id: "index-repo", triggers: [{ event: "repo/index.requested" }] },
  async ({ event, step }) => {
    const { githubToken, owner, repo } = event.data;

    const repoName = repo.replace(/\.git$/, "");
    const repoKey = `${owner}/${repoName}`;

    console.log("[Inngest] Starting repo indexing:", { repoKey, owner, repoName, githubTokenProvided: Boolean(githubToken) });

    // COMBINE EVERYTHING: Keeps files & 777 chunks in memory, returning only metadata
    const processingSummary = await step.run("process-and-index-repo", async () => {
      // 1. Fetch
      const fetchedFiles = await fetchRepoFiles(githubToken, owner, repoName);
      console.log("[Inngest] GitHub fetch complete:", { repoKey, fileCount: fetchedFiles.length });
      
      // 2. Chunk
      const chunkedDocs = await chunkFiles(fetchedFiles, repoKey);
      console.log("[Inngest] Chunking complete:", { repoKey, chunkCount: chunkedDocs.length });
      
      // 3. Save directly to Vector DB
      const result = await saveChunks(repoKey, chunkedDocs);
      console.log("[Inngest] Pinecone save complete:", { repoKey, saved: result.saved, chunkCount: result.chunkCount });

      // Return a lightweight summary object over the network wire
      return {
        fileCount: fetchedFiles.length,
        chunkCount: chunkedDocs.length,
        saved: result.saved
      };
    });

    const finalResult = {
      repo: repoKey,
      ...processingSummary
    };

    console.log("[Inngest] Repo indexing finished successfully:", finalResult);
    return finalResult;
  },
);
