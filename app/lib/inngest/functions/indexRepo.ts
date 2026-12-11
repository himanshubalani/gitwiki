import type { Document } from "@langchain/core/documents";
import { inngest } from "../client";
import { fetchRepoFiles, type RepoFile } from "@/lib/services/github";
import { chunkFiles, type ChunkMetadata } from "@/lib/services/chunker";
import { saveChunks } from "@/lib/services/vectorStore";

export const indexRepo = inngest.createFunction(
  { id: "index-repo", triggers: [{ event: "repo/index.requested" }] },
  async ({ event, step }) => {
    const { githubToken, owner, repo, ref } = event.data as {
      githubToken?: string;
      owner: string;
      repo: string;
      ref?: string;
    };

    const repoName = repo.replace(/\.git$/, "");
    const repoKey = `${owner}/${repoName}`;

    console.log("[Inngest] Starting repo indexing:", {
      repoKey,
      ref: ref ?? "default_branch",
      githubTokenProvided: Boolean(githubToken),
    });

    const fetched = await step.run("fetch-github-files", async () => {
      const result = await fetchRepoFiles(githubToken, owner, repoName, ref);
      console.log("[Inngest] GitHub fetch complete:", {
        repoKey,
        commitSha: result.commitSha,
        ref: result.ref,
        fileCount: result.files.length,
      });
      return result;
    });

    const documents = await step.run("chunk-files", async () => {
      const chunkedDocs = await chunkFiles(
        (fetched.files ?? []) as RepoFile[],
        repoKey,
        {
          commitSha: fetched.commitSha ?? "",
          ref: fetched.ref ?? "",
        }
      );
      console.log("[Inngest] Chunking complete:", {
        repoKey,
        commitSha: fetched.commitSha,
        chunkCount: chunkedDocs.length,
      });
      return chunkedDocs;
    });

    const saveResult = await step.run("save-to-pinecone", async () => {
      const result = await saveChunks(
        repoKey,
        documents as Document<Partial<ChunkMetadata>>[]
      );
      console.log("[Inngest] Pinecone save complete:", {
        repoKey,
        saved: result.saved,
        chunkCount: result.chunkCount,
      });
      return result;
    });

    return {
      repo: repoKey,
      ref: fetched.ref,
      commitSha: fetched.commitSha,
      fileCount: fetched.files?.length ?? 0,
      chunkCount: documents.length,
      saved: saveResult.saved,
    };
  }
);