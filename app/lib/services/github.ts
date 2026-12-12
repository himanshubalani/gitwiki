import { Octokit } from "@octokit/rest";

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  "vendor",
  "target",
  "__pycache__",
  ".gradle",
]);

const SKIP_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "svg", "ico", "webp", "bmp",
  "woff", "woff2", "ttf", "eot", "otf",
  "mp3", "mp4", "mov", "wav", "webm",
  "exe", "dll", "so", "dylib", "bin", "wasm",
  "class", "jar", "war", "ear",
  "zip", "tar", "gz", "tgz", "7z", "rar",
  "pdf", "lock", "map",
]);

const SKIP_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "Cargo.lock",
  "composer.lock",
  "go.sum",
]);

const MAX_FILES = 200;
const BLOB_CONCURRENCY = 15;

export interface RepoFile {
  path: string;
  content: string;
}

export interface ParsedRepo {
  owner: string;
  repo: string;
  repoKey: string;
}

export interface BranchSummary {
  name: string;
  sha: string;
}

export interface CommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
}

export interface RepoMeta {
  repoKey: string;
  defaultBranch: string;
  branches: BranchSummary[];
  commits: CommitSummary[];
}

export interface FetchRepoResult {
  files: RepoFile[];
  commitSha: string;
  ref: string;
  defaultBranch: string;
}

function shouldSkipFile(path: string, size?: number): boolean {
  const parts = path.split("/");
  const fileName = parts[parts.length - 1];

  if (parts.some((part) => SKIP_DIRS.has(part))) return true;
  if (SKIP_FILES.has(fileName)) return true;
  if (typeof size === "number" && size > 200_000) return true;

  const ext = fileName.includes(".")
    ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase()
    : "";

  if (SKIP_EXTENSIONS.has(ext)) return true;
  if (fileName.endsWith(".min.js")) return true;

  return false;
}

export function parseRepo(input: string): ParsedRepo {
  const clean = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//, "")
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");

  const [owner, repo] = clean.split("/");

  if (!owner || !repo) {
    throw new Error(
      `Invalid GitHub repository format: "${input}". Expected owner/repo or GitHub URL.`
    );
  }

  return { owner, repo, repoKey: `${owner}/${repo}` };
}

function createOctokit(token?: string) {
  return new Octokit({ auth: token || process.env.GITHUB_TOKEN });
}

async function getRepoInfoOrThrow(
  octokit: Octokit,
  owner: string,
  repo: string
) {
  return octokit.rest.repos.get({ owner, repo }).catch((err) => {
    if (err.status === 404) {
      throw new Error(
        `GitHub could not find ${owner}/${repo}. If it is private, provide a token with repo access.`
      );
    }
    throw err;
  });
}

export async function fetchRepoMeta(
  token: string | undefined,
  owner: string,
  repo: string,
  branch?: string
): Promise<RepoMeta> {
  const octokit = createOctokit(token);
  const { data: repoInfo } = await getRepoInfoOrThrow(octokit, owner, repo);

  const defaultBranch = repoInfo.default_branch;
  const targetBranch = branch?.trim() || defaultBranch;

  const [branchesRes, commitsRes] = await Promise.all([
    octokit.rest.repos.listBranches({
      owner,
      repo,
      per_page: 30,
    }),
    octokit.rest.repos.listCommits({
      owner,
      repo,
      sha: targetBranch,
      per_page: 15,
    }),
  ]);

  const branches: BranchSummary[] = branchesRes.data.map((b) => ({
    name: b.name,
    sha: b.commit.sha,
  }));

  const commits: CommitSummary[] = commitsRes.data.map((c) => ({
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    message: (c.commit.message || "").split("\n")[0].slice(0, 80),
    author: c.commit.author?.name || c.author?.login || "Unknown",
    date: c.commit.author?.date || "",
  }));

  return {
    repoKey: `${owner}/${repo}`,
    defaultBranch,
    branches,
    commits,
  };
}

export async function fetchRepoFiles(
  token: string | undefined,
  owner: string,
  repo: string,
  ref?: string
): Promise<FetchRepoResult> {
  const octokit = createOctokit(token);
  const { data: repoInfo } = await getRepoInfoOrThrow(octokit, owner, repo);

  if (repoInfo.private) {
    throw new Error("Only public repositories are supported.");
  }

  const defaultBranch = repoInfo.default_branch;
  const targetRef = ref?.trim() || defaultBranch;

  // Resolve exact immutable commit SHA for the requested branch/ref/commit
  const { data: commitData } = await octokit.rest.repos
    .getCommit({
      owner,
      repo,
      ref: targetRef,
    })
    .catch((err) => {
      if (err.status === 404 || err.status === 422) {
        throw new Error(
          `Could not resolve branch or commit "${targetRef}" in ${owner}/${repo}.`
        );
      }
      throw err;
    });

  const commitSha = commitData.sha;

  const { data: tree } = await octokit.rest.git.getTree({
    owner,
    repo,
    tree_sha: commitSha,
    recursive: "true",
  });

  const eligibleItems = tree.tree
    .filter(
      (item): item is typeof item & { path: string; sha: string } =>
        item.type === "blob" &&
        Boolean(item.path) &&
        Boolean(item.sha) &&
        !shouldSkipFile(item.path!, item.size)
    )
    .slice(0, MAX_FILES);

  const files: RepoFile[] = [];

  for (let i = 0; i < eligibleItems.length; i += BLOB_CONCURRENCY) {
    const batch = eligibleItems.slice(i, i + BLOB_CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(async (item) => {
        const { data: blob } = await octokit.rest.git.getBlob({
          owner,
          repo,
          file_sha: item.sha,
        });

        return {
          path: item.path,
          content: Buffer.from(blob.content, "base64").toString("utf8"),
        };
      })
    );
    files.push(...batchResults);
  }

  return {
    files,
    commitSha,
    ref: targetRef,
    defaultBranch,
  };
}