"use client";

import * as React from "react";
import {
  GitBranch,
  GitCommit,
  Terminal,
  Database,
  ShieldCheck,
  Sun,
  Moon,
  Layers,
  X,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  Conversation,
  ConversationContent,
} from "@/components/ai-elements/conversation";
import { Message } from "@/components/ai-elements/message";
import { Sources, SourceItem } from "@/components/ai-elements/sources";
import { MarkdownContent } from "@/components/ai-elements/markdown-content";
import { TaskProgress, TaskItem } from "@/components/ai-elements/task";
import { PromptInput } from "@/components/ai-elements/prompt-input";

interface BranchSummary {
  name: string;
  sha: string;
}

interface CommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceItem[];
}

export default function GitWikiPage() {
  const [themeDark, setThemeDark] = React.useState(true);
  const [selectedRepo, setSelectedRepo] = React.useState("");
  const [activeCommitSha, setActiveCommitSha] = React.useState<string | null>(null);
  const [repoInput, setRepoInput] = React.useState("");
  const [githubToken, setGithubToken] = React.useState("");

  // Branch & Commit customization (blank = default branch HEAD)
  const [selectedRef, setSelectedRef] = React.useState("");
  const [branches, setBranches] = React.useState<BranchSummary[]>([]);
  const [commits, setCommits] = React.useState<CommitSummary[]>([]);
  const [defaultBranch, setDefaultBranch] = React.useState<string | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = React.useState(false);
  const [metaError, setMetaError] = React.useState<string | null>(null);
  const [showHistoryPicker, setShowHistoryPicker] = React.useState(false);

  const [isIndexing, setIsIndexing] = React.useState(false);
  const [indexError, setIndexError] = React.useState<string | null>(null);
  const [activeSource, setActiveSource] = React.useState<SourceItem | null>(null);

  const [tasks, setTasks] = React.useState<TaskItem[]>([
    {
      title: "Fetch Tree",
      detail: "Awaiting repository URL...",
      status: "pending",
    },
    {
      title: "Code Chunking",
      detail: "Line-aware splitter (1000/150)",
      status: "pending",
    },
    {
      title: "Vector Embedding",
      detail: "Pinecone repo-namespaced upsert",
      status: "pending",
    },
  ]);

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = React.useState("");
  const [isAnswering, setIsAnswering] = React.useState(false);
  const sendingRef = React.useRef(false);

  const toggleTheme = () => {
    const next = !themeDark;
    setThemeDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // Fetch branches & recent commits for the entered GitHub repo
  const handleFetchRepoMeta = async (branchOverride?: string) => {
    if (!repoInput.trim()) return;
    setIsLoadingMeta(true);
    setMetaError(null);

    try {
      const res = await fetch("/api/repo/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: repoInput.trim(),
          githubToken: githubToken.trim() || undefined,
          branch: branchOverride,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch branches and commits");
      }

      setBranches(data.branches || []);
      setCommits(data.commits || []);
      setDefaultBranch(data.defaultBranch || null);
      setShowHistoryPicker(true);
    } catch (err: any) {
      setMetaError(err.message);
    } finally {
      setIsLoadingMeta(false);
    }
  };

  // Poll real indexing status instead of faking progress with setTimeout
  const pollIndexingStatus = async (eventId: string | null, repoKey: string) => {
    const maxAttempts = 40; // ~80s max
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));

      const params = new URLSearchParams({ repo: repoKey });
      if (eventId) params.set("eventId", eventId);

      const res = await fetch(`/api/index/status?${params.toString()}`);
      if (!res.ok) continue;

      const data = await res.json();

      if (data.status === "Completed") {
        setTasks([
          {
            title: "Fetch Tree",
            detail: `Fetched files from ${repoKey}`,
            status: "completed",
          },
          {
            title: "Code Chunking",
            detail: "Line ranges & commit SHA attached",
            status: "completed",
          },
          {
            title: "Vector Embedding",
            detail:
              data.output?.chunkCount != null
                ? `Upserted ${data.output.chunkCount} vectors to Pinecone`
                : `Namespace ready (${data.recordCount ?? "indexed"} vectors)`,
            status: "completed",
          },
        ]);
        if (data.output?.commitSha) {
          setActiveCommitSha(data.output.commitSha);
        }
        setSelectedRepo(repoKey);
        setIsIndexing(false);
        return;
      }

      if (data.status === "Failed" || data.status === "Cancelled") {
        throw new Error(
          data.output?.message || "Inngest indexing job failed. Check server logs."
        );
      }

      // Still running
      setTasks([
        {
          title: "Fetch Tree",
          detail: "Fetching repository tree & blobs...",
          status: attempt >= 1 ? "completed" : "running",
        },
        {
          title: "Code Chunking",
          detail: "Splitting code with line-number tracking...",
          status: attempt >= 2 ? "completed" : attempt >= 1 ? "running" : "pending",
        },
        {
          title: "Vector Embedding",
          detail: "Embedding & upserting into Pinecone...",
          status: attempt >= 2 ? "running" : "pending",
        },
      ]);
    }

    // Timed out polling, but job may still finish in background
    setSelectedRepo(repoKey);
    setIsIndexing(false);
  };

  const handleStartIndexing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim() || isIndexing) return;

    setIsIndexing(true);
    setIndexError(null);
    setTasks([
      {
        title: "Fetch Tree",
        detail: "Queuing Inngest indexing job...",
        status: "running",
      },
      {
        title: "Code Chunking",
        detail: "Waiting for repository files...",
        status: "pending",
      },
      {
        title: "Vector Embedding",
        detail: "Waiting for chunks...",
        status: "pending",
      },
    ]);

    try {
      const res = await fetch("/api/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: repoInput.trim(),
          githubToken: githubToken.trim() || undefined,
          ref: selectedRef.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to queue indexing");
      }

      await pollIndexingStatus(data.eventId ?? null, data.repo);
    } catch (err: any) {
      setIndexError(err.message || "Indexing failed");
      setTasks((prev) =>
        prev.map((t) =>
          t.status === "running"
            ? { ...t, status: "error", detail: err.message }
            : t
        )
      );
      setIsIndexing(false);
    }
  };

  const handleUseAlreadyIndexedRepo = () => {
    if (!repoInput.trim()) return;
    const clean = repoInput
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//, "")
      .replace(/\.git$/, "")
      .replace(/\/+$/, "");
    setSelectedRepo(clean);
  };

  const handleSendPrompt = async () => {
    if (!prompt.trim() || isAnswering || sendingRef.current) return;

    const targetRepo = selectedRepo || repoInput.trim();
    if (!targetRepo) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content:
            "Enter a GitHub repository URL on the left and index it (or click Use Repo) before asking questions.",
        },
      ]);
      return;
    }

    sendingRef.current = true;
    const userText = prompt;
    setPrompt("");
    setMessages((prev) => [
      ...prev,
      { id: Date.now().toString(), role: "user", content: userText },
    ]);
    setIsAnswering(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: targetRepo, question: userText }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to retrieve response");
      }

      if (data.repo && !selectedRepo) {
        setSelectedRepo(data.repo);
      }
      if (data.commitSha) {
        setActiveCommitSha(data.commitSha);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.answer || "No response generated.",
          sources: data.sources || [],
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: `Error: ${err.message}. Ensure the repository has been indexed in Pinecone.`,
          sources: [],
        },
      ]);
    } finally {
      sendingRef.current = false;
      setIsAnswering(false);
    }
  };

  const suggestions = [
    "How is this repository structured?",
    "Where are the main API routes or entry points?",
    "Explain the core data flow",
    "List external dependencies and configuration",
  ];

  const activeNamespace = selectedRepo
    ? selectedRepo.replace("/", "-")
    : "none";

  return (
    <div className="flex h-screen w-full flex-col bg-background text-foreground font-sans overflow-hidden">
      {/* Top Workbench Header */}
      <header className="h-12 border-b border-border bg-card px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-primary-subtle text-primary border border-primary/20 font-mono text-xs font-bold">
            <Layers className="w-3.5 h-3.5" />
            <span>GitWiki</span>
          </div>
          <span className="text-secondaryText font-mono text-xs">/</span>
          <span className="font-mono text-xs font-semibold text-foreground">
            {selectedRepo || "no-repo-selected"}
          </span>
          {selectedRepo && (
            <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full bg-elevated border border-border text-primary font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              Ready
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="hidden md:inline text-secondaryText text-[11px]">
            {themeDark ? "Graphite" : "Warm Paper"}
          </span>
          <button
            onClick={toggleTheme}
            className="p-1.5 rounded border border-border hover:bg-elevated transition-colors text-secondaryText hover:text-foreground"
            title="Toggle theme"
          >
            {themeDark ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-primary" />
            )}
          </button>
        </div>
      </header>

      {/* Main 2-Column Asymmetric Workbench */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Column (4 cols): Target Repository & Indexing Deck */}
        <aside className="lg:col-span-4 border-r border-border bg-card p-4 flex flex-col gap-4 overflow-y-auto">
          {/* Target Repo Form */}
          <div className="border border-border rounded-lg bg-background p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border/80">
              <span className="font-mono text-xs font-bold tracking-wider uppercase text-primary flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                Target Repository
              </span>
              <span className="font-mono text-[10px] text-secondaryText">
                {selectedRepo ? "ACTIVE" : "IDLE"}
              </span>
            </div>

            <form onSubmit={handleStartIndexing} className="space-y-3">
              <div>
                <label className="block font-mono text-[11px] text-secondaryText mb-1">
                  GITHUB_REPO_URL
                </label>
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  className="w-full bg-card border border-border rounded px-2.5 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="https://github.com/owner/repo"
                />

                {/* History / Branch / Commit Fetch Controls */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFetchRepoMeta()}
                    disabled={!repoInput.trim() || isLoadingMeta}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border bg-elevated hover:border-primary font-mono text-[10px] text-foreground disabled:opacity-40 transition-colors"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isLoadingMeta ? "animate-spin" : ""}`}
                    />
                    <span>
                      {isLoadingMeta ? "LOADING..." : "BRANCHES & COMMITS"}
                    </span>
                  </button>

                  {selectedRef && (
                    <button
                      type="button"
                      onClick={() => setSelectedRef("")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-primary/40 bg-primary-subtle font-mono text-[10px] text-primary"
                      title="Reset to default branch HEAD"
                    >
                      <span>REF: {selectedRef.slice(0, 12)}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}

                  {!selectedRepo && repoInput.trim() && (
                    <button
                      type="button"
                      onClick={handleUseAlreadyIndexedRepo}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border bg-card hover:border-primary font-mono text-[10px] text-secondaryText hover:text-foreground transition-colors"
                    >
                      Query Existing Index
                    </button>
                  )}
                </div>

                {metaError && (
                  <p className="mt-1.5 font-mono text-[10px] text-error">
                    {metaError}
                  </p>
                )}
              </div>

              {/* Branch & Commit History Picker */}
              {showHistoryPicker && (
                <div className="p-2.5 rounded-md border border-border bg-elevated space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-secondaryText uppercase font-bold">
                      Target History (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRef("")}
                      className={`px-1.5 py-0.5 rounded border ${
                        selectedRef === ""
                          ? "border-primary text-primary bg-primary-subtle"
                          : "border-border text-secondaryText"
                      }`}
                    >
                      Default ({defaultBranch || "HEAD"})
                    </button>
                  </div>

                  {branches.length > 0 && (
                    <div className="space-y-1">
                      <span className="block font-mono text-[10px] text-secondaryText">
                        BRANCHES
                      </span>
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {branches.map((b) => (
                          <button
                            key={b.name}
                            type="button"
                            onClick={() => {
                              setSelectedRef(b.name);
                              handleFetchRepoMeta(b.name);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                              selectedRef === b.name
                                ? "border-primary bg-primary-subtle text-primary font-semibold"
                                : "border-border bg-card text-foreground hover:border-primary/50"
                            }`}
                          >
                            <GitBranch className="w-2.5 h-2.5" />
                            <span>{b.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {commits.length > 0 && (
                    <div className="space-y-1">
                      <span className="block font-mono text-[10px] text-secondaryText">
                        RECENT COMMITS
                      </span>
                      <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                        {commits.map((c) => (
                          <button
                            key={c.sha}
                            type="button"
                            onClick={() => setSelectedRef(c.sha)}
                            className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded font-mono text-[10px] border transition-colors ${
                              selectedRef === c.sha
                                ? "border-primary bg-primary-subtle text-primary"
                                : "border-border bg-card text-foreground hover:border-primary/50"
                            }`}
                          >
                            <GitCommit className="w-3 h-3 shrink-0 text-primary" />
                            <span className="font-bold shrink-0">
                              {c.shortSha}
                            </span>
                            <span className="truncate text-secondaryText">
                              {c.message}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-mono text-[11px] text-secondaryText mb-1">
                  REF / COMMIT_SHA{" "}
                  <span className="opacity-60">(BLANK = DEFAULT)</span>
                </label>
                <input
                  type="text"
                  value={selectedRef}
                  onChange={(e) => setSelectedRef(e.target.value)}
                  className="w-full bg-card border border-border rounded px-2.5 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="main or 40-char commit SHA"
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] text-secondaryText mb-1">
                  GITHUB_TOKEN <span className="opacity-60">(OPTIONAL)</span>
                </label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  className="w-full bg-card border border-border rounded px-2.5 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  placeholder="ghp_••••••••••••"
                />
              </div>

              {indexError && (
                <p className="font-mono text-[11px] text-error">{indexError}</p>
              )}

              <button
                type="submit"
                disabled={isIndexing || !repoInput.trim()}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-mono text-xs font-semibold py-2 px-3 rounded flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isIndexing ? (
                  <span>INDEXING IN PROGRESS...</span>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    <span>INDEX TO PINECONE</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Indexing Telemetry */}
          <div className="border border-border rounded-lg bg-background p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border/80 font-mono text-xs">
              <span className="font-bold uppercase tracking-wider text-secondaryText">
                Pipeline Tasks
              </span>
              <span className="text-[10px] text-primary">INNGEST_DAG</span>
            </div>
            <TaskProgress tasks={tasks} />
          </div>

          {/* Dynamic Retrieval Metrics */}
          <div className="border border-border rounded-lg bg-background p-4 font-mono text-xs space-y-2">
            <div className="text-secondaryText font-bold uppercase tracking-wider text-[11px]">
              Retrieval Metrics
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2 rounded bg-elevated border border-border">
                <span className="block text-[10px] text-secondaryText">
                  VECTOR NAMESPACE
                </span>
                <span className="font-semibold text-primary truncate block">
                  {activeNamespace}
                </span>
              </div>
              <div className="p-2 rounded bg-elevated border border-border">
                <span className="block text-[10px] text-secondaryText">
                  PINNED COMMIT
                </span>
                <span className="font-semibold text-foreground truncate block">
                  {activeCommitSha ? activeCommitSha.slice(0, 7) : "—"}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Column (8 cols): Ask Your Codebase Terminal */}
        <main className="lg:col-span-8 flex flex-col bg-background min-h-0 relative">
          {/* Header Action Bar */}
          <div className="h-10 border-b border-border bg-card px-4 flex items-center justify-between font-mono text-xs shrink-0">
            <span className="text-secondaryText font-bold uppercase tracking-wider flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-primary" />
              Ask Your Codebase
            </span>
            <span className="text-[11px] text-secondaryText">
              Grounding: <strong className="text-foreground">STRICT</strong>{" "}
              (Commit + Line Cited)
            </span>
          </div>

          {/* Chat Transcript Area */}
          <Conversation className="flex-1">
            <ConversationContent>
              
{messages.length === 0 ? (
  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
    <div className="p-3 rounded-full bg-primary-subtle border border-primary/20 text-primary">
      <Terminal className="w-5 h-5" />
    </div>
    <div className="space-y-1 max-w-md">
      <h2 className="font-mono text-sm font-semibold text-foreground">
        {selectedRepo
          ? `Ready to query ${selectedRepo}`
          : "Index a GitHub repository to begin"}
      </h2>
      <p className="text-xs text-secondaryText">
        Every answer is grounded in Pinecone vector chunks with
        exact line numbers and commit-pinned GitHub links.
      </p>
    </div>
  </div>
) : (
  messages.map((m) => (
    <div key={m.id}>
      <Message role={m.role}>
        {m.role === "assistant" ? (
          <MarkdownContent content={m.content} />
        ) : (
          <p>{m.content}</p>
        )}

        {m.sources && m.sources.length > 0 && (
          <Sources
            sources={m.sources}
            onSelectSource={(source) => setActiveSource(source)}
          />
        )}
      </Message>
    </div>
  ))
)}
              {isAnswering && (
                <div className="p-3 border border-border bg-card rounded-lg flex items-center gap-2 font-mono text-xs text-primary animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  <span>
                    Scanning Pinecone index for embeddings matching query...
                  </span>
                </div>
              )}
            </ConversationContent>
          </Conversation>

          {/* Suggested Technical Prompts */}
          <div className="px-4 py-2 border-t border-border bg-elevated flex items-center gap-2 overflow-x-auto whitespace-nowrap">
            <span className="font-mono text-[10px] text-secondaryText font-bold uppercase tracking-wider">
              SUGGESTIONS:
            </span>
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                onClick={() => setPrompt(s)}
                className="font-mono text-[11px] px-2 py-0.5 rounded border border-border bg-card hover:border-primary text-secondaryText hover:text-foreground transition-colors"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Prompt Composer */}
          <div className="p-4 border-t border-border bg-card shrink-0">
            <PromptInput
              value={prompt}
              onChange={setPrompt}
              onSubmit={handleSendPrompt}
              disabled={isAnswering}
              placeholder="Ask how a pattern is implemented, find route handlers, or inspect schema..."
            />
          </div>

          {/* Source Drawer / Modal (First-class Code Inspector) */}
          {activeSource && (
            <div className="absolute inset-y-0 right-0 w-full sm:w-[28rem] border-l border-border bg-card shadow-2xl p-4 flex flex-col z-20 transition-all">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="font-mono text-xs font-semibold text-foreground flex items-center gap-1.5 truncate">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{activeSource.path}</span>
                </div>
                <button
                  onClick={() => setActiveSource(null)}
                  className="p-1 rounded hover:bg-elevated text-secondaryText"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3 flex-1 overflow-y-auto space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between text-[11px] text-secondaryText">
                  <span>
                    Lines:{" "}
                    <strong className="text-primary">
                      {activeSource.lines}
                    </strong>
                  </span>
                  {activeSource.commitSha && (
                    <span>
                      Commit:{" "}
                      <strong className="text-foreground">
                        {activeSource.commitSha.slice(0, 7)}
                      </strong>
                    </span>
                  )}
                </div>

                <div className="p-3 bg-[#111312] border border-border rounded text-[#E0E0DC] leading-relaxed text-[11px] overflow-x-auto">
                  <pre>
                    {activeSource.snippet ||
                      "// No snippet available for this chunk."}
                  </pre>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                {activeSource.url ? (
                  <a
                    href={activeSource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 font-semibold"
                  >
                    <span>Open on GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span />
                )}

                <button
                  onClick={() => setActiveSource(null)}
                  className="px-3 py-1.5 font-mono text-xs bg-elevated hover:bg-primary-subtle text-foreground rounded border border-border"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}