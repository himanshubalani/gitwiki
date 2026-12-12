"use client";

import * as React from "react";
import {
  ChevronDown,
  GitBranch,
  GitCommit,
  RefreshCw,
  Sun,
  Moon,
  Search,
  X,
  ExternalLink,
} from "lucide-react";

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

export interface IndexedRepoSummary {
  repo: string;
  namespace: string;
  recordCount: number;
  commitSha?: string;
  ref?: string;
}

interface RepoHeaderProps {
  selectedRepo: string;
  repoInput: string;
  onRepoInputChange: (val: string) => void;
  githubToken: string;
  onGithubTokenChange: (val: string) => void;
  selectedRef: string;
  onSelectedRefChange: (val: string) => void;
  activeCommitSha: string | null;
  indexedRef: string | null;
  branches: BranchSummary[];
  commits: CommitSummary[];
  defaultBranch: string | null;
  isLoadingMeta: boolean;
  metaError: string | null;
  onFetchMeta: (branchOverride?: string) => void;
  onStartIndexing: () => void;
  onUseExisting: () => void;
  isIndexing: boolean;
  indexError: string | null;
  onTogglePipeline?: () => void;
  themeDark: boolean;
  onToggleTheme: () => void;
  indexedRepos?: IndexedRepoSummary[];
  onSelectIndexedRepo?: (item: IndexedRepoSummary) => void;
}

export function RepoHeader({
  selectedRepo,
  repoInput,
  onRepoInputChange,
  githubToken,
  onGithubTokenChange,
  selectedRef,
  onSelectedRefChange,
  activeCommitSha,
  indexedRef,
  branches,
  commits,
  defaultBranch,
  isLoadingMeta,
  metaError,
  onFetchMeta,
  onStartIndexing,
  onUseExisting,
  isIndexing,
  indexError,
  onTogglePipeline,
  themeDark,
  onToggleTheme,
  indexedRepos = [],
  onSelectIndexedRepo,
}: RepoHeaderProps) {
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<"branches" | "commits">(
    "branches"
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const popoverRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setPopoverOpen(false);
      }
    };
    if (popoverOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [popoverOpen]);

  // Determine if the selected ref/commit differs from the currently indexed commit
  const isStale = Boolean(
    selectedRepo &&
      selectedRef.trim() &&
      activeCommitSha &&
      selectedRef.trim() !== activeCommitSha &&
      selectedRef.trim() !== indexedRef
  );

  const filteredBranches = branches.filter((b) =>
    b.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredCommits = commits.filter(
    (c) =>
      c.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.shortSha.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.author.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <header className="h-14 border-b border-[var(--border-soft)] bg-[var(--surface-base)] px-4 md:px-6 flex items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Brand + Repo Pill + Commit + Status */}
      <div className="flex items-center gap-2.5 min-w-0 relative" ref={popoverRef}>
        <span className="font-semibold text-[15px] tracking-tight text-[var(--text-primary)] shrink-0">
          GitWiki
        </span>

        <span className="text-[var(--text-muted)]">·</span>

        {/* Repo Switcher Pill */}
        <button
          type="button"
          onClick={() => setPopoverOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)] text-[13px] font-mono text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-[280px] transition-colors cursor-pointer"
        >
          <span className="truncate">
            {selectedRepo || "Select repository"}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
        </button>

        {/* Pinned Commit Chip */}
        {activeCommitSha && selectedRepo && (
          <a
            href={`https://github.com/${selectedRepo}/commit/${activeCommitSha}`}
            target="_blank"
            rel="noopener noreferrer"
            title={`Pinned commit ${activeCommitSha} · Namespace ${selectedRepo.replace("/", "-")}`}
            className="hidden sm:inline-flex items-center gap-1 font-mono text-[12px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <span>@{activeCommitSha.slice(0, 7)}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}

        {/* Status Chip */}
        {isIndexing ? (
          <button
            type="button"
            onClick={onTogglePipeline}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)] text-[12px] font-medium cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
            <span>Indexing</span>
          </button>
        ) : indexError ? (
          <button
            type="button"
            onClick={onTogglePipeline}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--error-subtle)] text-[var(--error)] text-[12px] font-medium cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--error)]" />
            <span>Failed</span>
          </button>
        ) : isStale ? (
          <span
            title="Selected branch or commit differs from the indexed version"
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--stale-subtle)] text-[var(--stale)] text-[12px] font-medium"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--stale)]" />
            <span>Stale</span>
          </span>
        ) : selectedRepo ? (
          <button
            type="button"
            onClick={onTogglePipeline}
            className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)] text-[12px] font-medium cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
            <span>Ready</span>
          </button>
        ) : null}

        {/* Repo Switcher Popover */}
        {popoverOpen && (
          <div className="absolute top-full left-0 mt-2 w-[340px] sm:w-[400px] rounded-xl border border-[var(--border)] bg-[var(--surface-base)] shadow-lg p-4 space-y-3 z-50">
            <div className="space-y-2">
              <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
                GitHub repository
              </label>
              <input
                type="text"
                value={repoInput}
                onChange={(e) => onRepoInputChange(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 py-1.5 font-mono text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {/* Already-indexed repos list */}
            {indexedRepos.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-[var(--text-tertiary)]">
                  Already indexed ({indexedRepos.length})
                </div>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--border)] divide-y divide-[var(--border-soft)]">
                  {indexedRepos.map((item) => (
                    <button
                      key={item.namespace}
                      type="button"
                      onClick={() => {
                        onSelectIndexedRepo?.(item);
                        setPopoverOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-[12.5px] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer ${
                        selectedRepo === item.repo
                          ? "bg-[var(--accent-subtle)] text-[var(--accent)] font-medium"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="font-mono truncate">{item.repo}</span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                        {item.commitSha
                          ? `@${item.commitSha.slice(0, 7)}`
                          : `${item.recordCount} chunks`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Single Ref Chip + Load Branches/Commits */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onFetchMeta()}
                disabled={!repoInput.trim() || isLoadingMeta}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-secondary)] disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingMeta ? "animate-spin" : ""}`}
                />
                <span>
                  {isLoadingMeta ? "Loading history..." : "Branches & commits"}
                </span>
              </button>

              {selectedRef && (
                <button
                  type="button"
                  onClick={() => onSelectedRefChange("")}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-subtle)] text-[var(--accent)] font-mono text-[11.5px]"
                  title="Reset to default branch HEAD"
                >
                  <span>{selectedRef.slice(0, 12)}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {metaError && (
              <p className="text-[12.5px] text-[var(--error)]">{metaError}</p>
            )}

            {/* Searchable Branches / Commits Tabs */}
            {(branches.length > 0 || commits.length > 0) && (
              <div className="border border-[var(--border)] rounded-lg overflow-hidden">
                <div className="flex items-center border-b border-[var(--border-soft)] bg-[var(--surface-raised)] px-2 pt-1.5 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("branches")}
                    className={`pb-1.5 px-2 text-[12.5px] font-medium border-b-2 transition-colors ${
                      activeTab === "branches"
                        ? "border-[var(--accent)] text-[var(--text-primary)]"
                        : "border-transparent text-[var(--text-tertiary)]"
                    }`}
                  >
                    Branches ({branches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("commits")}
                    className={`pb-1.5 px-2 text-[12.5px] font-medium border-b-2 transition-colors ${
                      activeTab === "commits"
                        ? "border-[var(--accent)] text-[var(--text-primary)]"
                        : "border-transparent text-[var(--text-tertiary)]"
                    }`}
                  >
                    Commits ({commits.length})
                  </button>
                </div>

                <div className="p-2 border-b border-[var(--border-soft)] flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Filter ${activeTab}...`}
                    className="w-full bg-transparent text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-soft)]">
                  {activeTab === "branches" ? (
                    filteredBranches.length === 0 ? (
                      <div className="p-3 text-[12.5px] text-[var(--text-tertiary)] text-center">
                        No matching branches
                      </div>
                    ) : (
                      filteredBranches.map((b) => (
                        <button
                          key={b.name}
                          type="button"
                          onClick={() => {
                            onSelectedRefChange(b.name);
                            onFetchMeta(b.name);
                          }}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between text-[12.5px] hover:bg-[var(--surface-raised)] ${
                            selectedRef === b.name
                              ? "bg-[var(--accent-subtle)] text-[var(--accent)] font-medium"
                              : "text-[var(--text-primary)]"
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 font-mono truncate">
                            <GitBranch className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{b.name}</span>
                          </span>
                          {b.name === defaultBranch && (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              default
                            </span>
                          )}
                        </button>
                      ))
                    )
                  ) : filteredCommits.length === 0 ? (
                    <div className="p-3 text-[12.5px] text-[var(--text-tertiary)] text-center">
                      No matching commits
                    </div>
                  ) : (
                    filteredCommits.map((c) => (
                      <button
                        key={c.sha}
                        type="button"
                        title={c.message}
                        onClick={() => onSelectedRefChange(c.sha)}
                        className={`w-full text-left px-3 py-2 flex items-center gap-2 text-[12.5px] hover:bg-[var(--surface-raised)] ${
                          selectedRef === c.sha
                            ? "bg-[var(--accent-subtle)] text-[var(--accent)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        <GitCommit className="w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" />
                        <span className="font-mono text-[11.5px] font-medium shrink-0">
                          {c.shortSha}
                        </span>
                        <span className="truncate text-[var(--text-secondary)]">
                          {c.message}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Advanced: Custom SHA & GitHub Token */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-[12px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                {showAdvanced ? "Hide advanced" : "Advanced (token / custom SHA)"}
              </button>

              {showAdvanced && (
                <div className="mt-2 space-y-2 pt-2 border-t border-[var(--border-soft)]">
                  <input
                    type="text"
                    value={selectedRef}
                    onChange={(e) => onSelectedRefChange(e.target.value)}
                    placeholder="Branch name or 40-char commit SHA"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--text-primary)] focus:outline-none"
                  />
                  <input
                    type="password"
                    value={githubToken}
                    onChange={(e) => onGithubTokenChange(e.target.value)}
                    placeholder="Optional GitHub token (ghp_...)"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Popover Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-soft)]">
              <button
                type="button"
                onClick={() => {
                  onUseExisting();
                  setPopoverOpen(false);
                }}
                disabled={!repoInput.trim()}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
              >
                Use existing
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartIndexing();
                  setPopoverOpen(false);
                }}
                disabled={!repoInput.trim() || isIndexing}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] text-[13px] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {selectedRepo ? "Re-index" : "Index repository"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Re-index + Theme Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {selectedRepo && (
          <button
            type="button"
            onClick={onStartIndexing}
            disabled={isIndexing}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
              isStale
                ? "bg-[var(--stale-subtle)] border border-[var(--stale)]/40 text-[var(--stale)]"
                : "border border-[var(--border)] bg-[var(--surface-base)] hover:bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isIndexing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Re-index</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label={themeDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {themeDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}