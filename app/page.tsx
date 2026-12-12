"use client";

import * as React from "react";
import {
  GitBranch,
  Scissors,
  Database,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import {
  Conversation,
  ConversationContent,
} from "@/components/ai-elements/conversation";
import { Message } from "@/components/ai-elements/message";
import { Sources, SourceItem } from "@/components/ai-elements/sources";
import { MarkdownContent } from "@/components/ai-elements/markdown-content";
import {
  ChainOfThought,
  ChainOfThoughtHeader,
  ChainOfThoughtContent,
  ChainOfThoughtStep,
  ChainOfThoughtSearchResults,
  ChainOfThoughtSearchResult,
  StepStatus,
} from "@/components/ai-elements/chain-of-thought";
import { PromptInput } from "@/components/ai-elements/prompt-input";
import { SourceDrawer } from "@/components/source-drawer";
import {
  RepoHeader,
  BranchSummary,
  CommitSummary,
  IndexedRepoSummary,
} from "@/components/repo-header";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceItem[];
  commitSha?: string;
}

interface PipelineStepState {
  status: StepStatus;
  detail: string;
  badge?: string;
}

export default function GitWikiPage() {
  const [themeDark, setThemeDark] = React.useState(false);

  const [selectedRepo, setSelectedRepo] = React.useState("");
  const [activeCommitSha, setActiveCommitSha] = React.useState<string | null>(
    null
  );
  const [indexedRef, setIndexedRef] = React.useState<string | null>(null);

  const [repoInput, setRepoInput] = React.useState("");
  const [githubToken, setGithubToken] = React.useState("");
  const [selectedRef, setSelectedRef] = React.useState("");
  const [showOnboardingRef, setShowOnboardingRef] = React.useState(false);

  const [branches, setBranches] = React.useState<BranchSummary[]>([]);
  const [commits, setCommits] = React.useState<CommitSummary[]>([]);
  const [defaultBranch, setDefaultBranch] = React.useState<string | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = React.useState(false);
  const [metaError, setMetaError] = React.useState<string | null>(null);

  const [isIndexing, setIsIndexing] = React.useState(false);
  const [indexError, setIndexError] = React.useState<string | null>(null);
  const [pipelineOpen, setPipelineOpen] = React.useState(false);
  const [showPipeline, setShowPipeline] = React.useState(false);
  const [indexedAtLabel, setIndexedAtLabel] = React.useState<string | null>(null);

  const [steps, setSteps] = React.useState<{
    fetch: PipelineStepState;
    chunk: PipelineStepState;
    embed: PipelineStepState;
  }>({
    fetch: { status: "pending", detail: "Waiting to start" },
    chunk: { status: "pending", detail: "Line-aware code splitting" },
    embed: { status: "pending", detail: "Vectorizing into repository namespace" },
  });

  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = React.useState("");
  const [isAnswering, setIsAnswering] = React.useState(false);
  const [activeSource, setActiveSource] = React.useState<SourceItem | null>(
    null
  );
  const sendingRef = React.useRef(false);

  // Indexed repos from Pinecone (community cache)
  const [indexedRepos, setIndexedRepos] = React.useState<IndexedRepoSummary[]>([]);

  const fetchIndexedRepos = React.useCallback(async () => {
    try {
      const res = await fetch("/api/repos");
      if (!res.ok) return;
      const data = await res.json();
      setIndexedRepos(data.repos || []);
    } catch {
      // non-fatal
    }
  }, []);

  React.useEffect(() => {
    fetchIndexedRepos();
  }, [fetchIndexedRepos]);

  const toggleTheme = () => {
    const next = !themeDark;
    setThemeDark(next);
    document.documentElement.classList.toggle("dark", next);
  };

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
    } catch (err: any) {
      setMetaError(err.message);
    } finally {
      setIsLoadingMeta(false);
    }
  };

  const pollIndexingStatus = async (eventId: string | null, repoKey: string) => {
    const maxAttempts = 40;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));

      const params = new URLSearchParams({ repo: repoKey });
      if (eventId) params.set("eventId", eventId);

      const res = await fetch(`/api/index/status?${params.toString()}`);
      if (!res.ok) continue;

      const data = await res.json();

      if (data.status === "Completed") {
        setSteps({
          fetch: {
            status: "complete",
            detail: `Fetched source tree from ${repoKey}`,
            badge:
              data.output?.fileCount != null
                ? `${data.output.fileCount} files`
                : undefined,
          },
          chunk: {
            status: "complete",
            detail: "Attached line ranges & commit SHA",
            badge:
              data.output?.chunkCount != null
                ? `${data.output.chunkCount} chunks`
                : undefined,
          },
          embed: {
            status: "complete",
            detail: "Vector index ready for queries",
            badge:
              data.recordCount != null
                ? `${data.recordCount} vectors`
                : undefined,
          },
        });
        if (data.output?.commitSha) {
          setActiveCommitSha(data.output.commitSha);
        }
        setIndexedRef(selectedRef.trim() || defaultBranch || "HEAD");
        setSelectedRepo(repoKey);
        setIndexedAtLabel("just now");
        setIsIndexing(false);
        setPipelineOpen(false); // Auto-collapse when done
        fetchIndexedRepos();
        return;
      }

      if (data.status === "Failed" || data.status === "Cancelled") {
        throw new Error(
          data.output?.message || "Indexing job failed. Check server logs."
        );
      }

      setSteps({
        fetch: {
          status: attempt >= 1 ? "complete" : "active",
          detail: "Fetching repository tree and blobs...",
        },
        chunk: {
          status: attempt >= 2 ? "complete" : attempt >= 1 ? "active" : "pending",
          detail: "Splitting code with line-number tracking...",
        },
        embed: {
          status: attempt >= 2 ? "active" : "pending",
          detail: "Generating embeddings and storing vectors...",
        },
      });
    }

    setSelectedRepo(repoKey);
    setIsIndexing(false);
  };

  const handleStartIndexing = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!repoInput.trim() || isIndexing) return;

    setIsIndexing(true);
    setIndexError(null);
    setShowPipeline(true);
    setPipelineOpen(true);

    setSteps({
      fetch: { status: "active", detail: "Queuing background indexing job..." },
      chunk: { status: "pending", detail: "Waiting for repository files..." },
      embed: { status: "pending", detail: "Waiting for chunks..." },
    });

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
      const message = err.message || "Indexing failed";
      setIndexError(message);
      setSteps((prev) => ({
        fetch:
          prev.fetch.status === "active"
            ? { status: "error", detail: message }
            : prev.fetch,
        chunk:
          prev.chunk.status === "active"
            ? { status: "error", detail: message }
            : prev.chunk,
        embed:
          prev.embed.status === "active"
            ? { status: "error", detail: message }
            : prev.embed,
      }));
      setIsIndexing(false);
    }
  };

  const handleUseExistingRepo = () => {
    if (!repoInput.trim()) return;
    const clean = repoInput
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//, "")
      .replace(/\.git$/, "")
      .replace(/\/+$/, "");
    setSelectedRepo(clean);
  };

  const handleSendPrompt = async (overridePrompt?: string) => {
    const textToSend = (overridePrompt ?? prompt).trim();
    if (!textToSend || isAnswering || sendingRef.current) return;

    const targetRepo = selectedRepo || repoInput.trim();
    if (!targetRepo) return;

    const userId = `user-${crypto.randomUUID()}`;
    const assistantId = `assistant-${crypto.randomUUID()}`;

    sendingRef.current = true;
    setPrompt("");
    setMessages((prev) => [
      ...prev,
      { id: userId, role: "user", content: textToSend },
    ]);
    setIsAnswering(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo: targetRepo, question: textToSend }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to retrieve response");
      }

      const contentType = res.headers.get("Content-Type") ?? "";

      // ── Non-streaming (empty-index) JSON response ─────────────────────────
      if (contentType.includes("application/json")) {
        const data = await res.json();
        if (data.repo && !selectedRepo) setSelectedRepo(data.repo);
        if (data.commitSha) setActiveCommitSha(data.commitSha);
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            content: data.answer || "No response generated.",
            sources: data.sources || [],
            commitSha: data.commitSha,
          },
        ]);
        return;
      }

      // ── Streaming NDJSON response ─────────────────────────────────────────
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let metaReceived = false;

      // Seed the assistant message so it appears immediately
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: "assistant", content: "", sources: [] },
      ]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let event: Record<string, unknown>;
          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }

          if (event.type === "meta") {
            metaReceived = true;
            if (event.repo && !selectedRepo) setSelectedRepo(event.repo as string);
            if (event.commitSha) setActiveCommitSha(event.commitSha as string);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      sources: (event.sources as typeof m.sources) || [],
                      commitSha: (event.commitSha as string) ?? undefined,
                    }
                  : m
              )
            );
          } else if (event.type === "delta") {
            answer += event.text as string;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: answer } : m
              )
            );
          } else if (event.type === "error") {
            throw new Error((event.error as string) || "Stream error");
          }
        }
      }

      if (!metaReceived && !answer) {
        throw new Error("Empty response from server.");
      }
    } catch (err: any) {
      setMessages((prev) => {
        const existing = prev.find((m) => m.id === assistantId);
        if (existing) {
          return prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: m.content || `Could not answer that: ${err.message}. Ensure the repository has been indexed.`,
                }
              : m
          );
        }
        return [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            content: `Could not answer that: ${err.message}. Ensure the repository has been indexed.`,
            sources: [],
          },
        ];
      });
    } finally {
      sendingRef.current = false;
      setIsAnswering(false);
    }
  };

  const suggestions = [
    {
      title: "Architecture",
      prompt: "How is this repository structured?",
    },
    {
      title: "Entry points",
      prompt: "Where are the main API routes or entry points?",
    },
    {
      title: "Data flow",
      prompt: "Explain the core data flow",
    },
    {
      title: "Dependencies",
      prompt: "List external dependencies and configuration",
    },
  ];

  const hasConversation = messages.length > 0;

  return (
    <div className="flex h-screen w-full flex-col bg-[var(--surface-base)] text-[var(--text-primary)] overflow-hidden">
      <RepoHeader
        selectedRepo={selectedRepo}
        repoInput={repoInput}
        onRepoInputChange={setRepoInput}
        githubToken={githubToken}
        onGithubTokenChange={setGithubToken}
        selectedRef={selectedRef}
        onSelectedRefChange={setSelectedRef}
        activeCommitSha={activeCommitSha}
        indexedRef={indexedRef}
        branches={branches}
        commits={commits}
        defaultBranch={defaultBranch}
        isLoadingMeta={isLoadingMeta}
        metaError={metaError}
        onFetchMeta={handleFetchRepoMeta}
        onStartIndexing={() => handleStartIndexing()}
        onUseExisting={handleUseExistingRepo}
        isIndexing={isIndexing}
        indexError={indexError}
        onTogglePipeline={() => {
          setShowPipeline(true);
          setPipelineOpen((v) => !v);
        }}
        themeDark={themeDark}
        onToggleTheme={toggleTheme}
        indexedRepos={indexedRepos}
        onSelectIndexedRepo={(item) => {
          setSelectedRepo(item.repo);
          setRepoInput(item.repo);
          setActiveCommitSha(item.commitSha ?? null);
          setIndexedRef(item.ref ?? null);
          setMessages([]);
          setActiveSource(null);
        }}
      />

      {/* Main Content Grid: Chat (minmax(0,1fr)) + Optional Source Drawer (420px) */}
      <div className="flex-1 grid grid-cols-[minmax(0,1fr)_auto] min-h-0">
        <main className="min-w-0 flex flex-col min-h-0">
          {/* Chain of Thought Pipeline (Empty-state / Header-toggled) */}
          {showPipeline && (
            <div className="border-b border-[var(--border-soft)] px-4 md:px-6 py-2.5">
              <div className="max-w-[100ch] mx-auto">
                <ChainOfThought
                  open={pipelineOpen}
                  onOpenChange={setPipelineOpen}
                >
                  <ChainOfThoughtHeader>
                    {isIndexing
                      ? `Indexing ${repoInput.trim() || selectedRepo}...`
                      : indexError
                      ? "Indexing failed"
                      : `Indexed 3 steps${indexedAtLabel ? ` · ${indexedAtLabel}` : ""}`}
                  </ChainOfThoughtHeader>
                  <ChainOfThoughtContent>
                    <ChainOfThoughtStep
                      icon={GitBranch}
                      label="Fetching file tree"
                      description={steps.fetch.detail}
                      status={steps.fetch.status}
                    >
                      {steps.fetch.badge && (
                        <ChainOfThoughtSearchResults>
                          <ChainOfThoughtSearchResult>
                            {steps.fetch.badge}
                          </ChainOfThoughtSearchResult>
                        </ChainOfThoughtSearchResults>
                      )}
                    </ChainOfThoughtStep>

                    <ChainOfThoughtStep
                      icon={Scissors}
                      label="Chunking code"
                      description={steps.chunk.detail}
                      status={steps.chunk.status}
                    >
                      {steps.chunk.badge && (
                        <ChainOfThoughtSearchResults>
                          <ChainOfThoughtSearchResult>
                            {steps.chunk.badge}
                          </ChainOfThoughtSearchResult>
                        </ChainOfThoughtSearchResults>
                      )}
                    </ChainOfThoughtStep>

                    <ChainOfThoughtStep
                      icon={Database}
                      label="Embedding vectors"
                      description={steps.embed.detail}
                      status={steps.embed.status}
                    >
                      {steps.embed.badge && (
                        <ChainOfThoughtSearchResults>
                          <ChainOfThoughtSearchResult>
                            {steps.embed.badge}
                          </ChainOfThoughtSearchResult>
                        </ChainOfThoughtSearchResults>
                      )}
                    </ChainOfThoughtStep>
                  </ChainOfThoughtContent>
                </ChainOfThought>
                      
                {indexError && (
                  <button
                    type="button"
                    onClick={() => handleStartIndexing()}
                    className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--error)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry indexing</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* State 1: No Repo Selected Yet (Centered Onboarding) */}
          {!selectedRepo && !hasConversation ? (
            <div className="flex-1 overflow-y-auto px-4 md:px-6 flex items-center justify-center">
              <div className="w-full max-w-[540px] space-y-6 py-10">
                <div className="space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    Ask any GitHub repository
                  </h1>
                  <p className="text-[15px] text-[var(--text-secondary)]">
                    Every answer is grounded in indexed source code with
                    commit-pinned citations and line ranges.
                  </p>
                </div>

                <form onSubmit={handleStartIndexing} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="Paste a GitHub repository URL or owner/repo"
                      className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-input)] px-3.5 py-2.5 font-mono text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={isIndexing || !repoInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-[14px] font-medium text-[var(--accent-foreground)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
                    >
                      <span>{isIndexing ? "Indexing..." : "Index repository"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--text-tertiary)]">
                    <button
                      type="button"
                      onClick={() => setShowOnboardingRef((v) => !v)}
                      className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {showOnboardingRef
                        ? "Hide branch / commit"
                        : "Specify branch or commit"}
                    </button>

                    {repoInput.trim() && (
                      <button
                        type="button"
                        onClick={handleUseExistingRepo}
                        className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        Already indexed? Query directly →
                      </button>
                    )}
                  </div>

                  {showOnboardingRef && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        value={selectedRef}
                        onChange={(e) => setSelectedRef(e.target.value)}
                        placeholder="Branch or commit SHA (optional)"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <input
                        type="password"
                        value={githubToken}
                        onChange={(e) => setGithubToken(e.target.value)}
                        placeholder="GitHub token for private repos"
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  )}
                </form>

                {/* Quick-pick: already-indexed repos */}
                {indexedRepos.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[12.5px] text-[var(--text-tertiary)]">
                      Or explore an already-indexed repository:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {indexedRepos.slice(0, 4).map((item) => (
                        <button
                          key={item.namespace}
                          type="button"
                          onClick={() => {
                            setSelectedRepo(item.repo);
                            setRepoInput(item.repo);
                            setActiveCommitSha(item.commitSha ?? null);
                            setIndexedRef(item.ref ?? null);
                            setMessages([]);
                            setActiveSource(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)] font-mono text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <span>{item.repo}</span>
                          {item.commitSha && (
                            <span className="text-[var(--text-muted)]">
                              @{item.commitSha.slice(0, 7)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : !hasConversation ? (
            /* State 2: Repo Ready (Centered Prompt + 2x2 Suggestion Grid) */
            <div className="flex-1 overflow-y-auto px-4 md:px-6 flex items-center justify-center">
              <div className="w-full max-w-[660px] space-y-6 py-10">
                <div className="space-y-1">
                  <div className="font-mono text-[13px] text-[var(--text-tertiary)]">
                    {selectedRepo}
                    {activeCommitSha ? ` @${activeCommitSha.slice(0, 7)}` : ""}
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    What would you like to know?
                  </h1>
                </div>

                <PromptInput
                  value={prompt}
                  onChange={setPrompt}
                  onSubmit={() => handleSendPrompt()}
                  disabled={isAnswering}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {suggestions.map((s) => (
                    <button
                      key={s.title}
                      type="button"
                      onClick={() => handleSendPrompt(s.prompt)}
                      className="text-left p-3.5 rounded-xl border border-(--border) bg-[var(--surface-base)] hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-0.5"
                    >
                      <div className="text-[13px] font-medium text-[var(--text-primary)]">
                        {s.title}
                      </div>
                      <div className="text-[13px] text-[var(--text-tertiary)]">
                        {s.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* State 3: Active Conversation + Docked Composer */
            <>
              <Conversation className="flex-1">
                <ConversationContent className="max-w-[100ch] mx-auto w-full py-6 space-y-8">
                  {messages.map((m) => (
                    <Message key={m.id} role={m.role}>
                      {m.role === "assistant" ? (
                        <MarkdownContent
                          content={m.content}
                          sources={m.sources}
                          onSelectSource={(src) => setActiveSource(src)}
                          onSelectCitation={(idx) => {
                            const src = m.sources?.[idx];
                            if (src) setActiveSource(src);
                          }}
                        />
                      ) : (
                        <p>{m.content}</p>
                      )}

                      {m.role === "assistant" &&
                        m.sources &&
                        m.sources.length > 0 && (
                          <Sources
                            sources={m.sources}
                            activeSource={activeSource}
                            onSelectSource={(src) => setActiveSource(src)}
                            commitSha={m.commitSha || activeCommitSha || undefined}
                            repo={selectedRepo}
                            answerText={m.content}
                          />
                        )}
                    </Message>
                  ))}

                  {isAnswering && (
                    <div className="flex items-center gap-2 text-[13.5px] text-[var(--text-tertiary)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                      <span>Searching indexed chunks...</span>
                    </div>
                  )}
                </ConversationContent>
              </Conversation>

              <div className="px-4 md:px-6 pb-4 pt-2 border-t border-[var(--border-soft)] bg-[var(--surface-base)] shrink-0">
                <div className="max-w-[100ch] mx-auto">
                  <PromptInput
                    value={prompt}
                    onChange={setPrompt}
                    onSubmit={() => handleSendPrompt()}
                    disabled={isAnswering}
                  />
                </div>
              </div>
            </>
          )}
        </main>

        {/* Source Drawer (Side panel >=1280px, Overlay 768-1279px, Bottom sheet <768px) */}
        <SourceDrawer
          source={activeSource}
          onClose={() => setActiveSource(null)}
        />
      </div>
    </div>
  );
}