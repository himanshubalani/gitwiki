import * as React from "react";
import { cn } from "@/lib/utils";
import { FileCode, ExternalLink, AlertTriangle, Copy, Check } from "lucide-react";

export interface SourceItem {
  path: string;
  lines: string;
  startLine?: number;
  endLine?: number;
  commitSha?: string;
  ref?: string;
  url?: string;
  snippet?: string;
  score?: number;
}

interface SourcesProps {
  sources: SourceItem[];
  activeSource?: SourceItem | null;
  onSelectSource?: (source: SourceItem) => void;
  commitSha?: string;
  repo?: string;
  answerText?: string;
  className?: string;
}

interface GroupedFile {
  path: string;
  items: { source: SourceItem; citationIndex: number }[];
  maxScore: number;
}

export function Sources({
  sources,
  activeSource,
  onSelectSource,
  commitSha,
  repo,
  answerText,
  className,
}: SourcesProps) {
  const [copied, setCopied] = React.useState(false);

  if (!sources || sources.length === 0) return null;

  const groupedMap = new Map<string, GroupedFile>();
  sources.forEach((src, idx) => {
    const existing = groupedMap.get(src.path);
    const score = typeof src.score === "number" ? src.score : 0;
    if (existing) {
      existing.items.push({ source: src, citationIndex: idx + 1 });
      existing.maxScore = Math.max(existing.maxScore, score);
    } else {
      groupedMap.set(src.path, {
        path: src.path,
        items: [{ source: src, citationIndex: idx + 1 }],
        maxScore: score,
      });
    }
  });

  const groupedFiles = Array.from(groupedMap.values());
  const topScore = Math.max(
    ...sources.map((s) => (typeof s.score === "number" ? s.score : 1))
  );
  const isLowConfidence = topScore < 0.5;

  const resolvedCommit = commitSha || sources[0]?.commitSha;
  const commitUrl =
    repo && resolvedCommit
      ? `https://github.com/${repo}/commit/${resolvedCommit}`
      : undefined;

  const handleCopy = () => {
    if (!answerText) return;
    navigator.clipboard.writeText(answerText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={cn("pt-2 space-y-2.5", className)}>
      {isLowConfidence && (
        <div className="flex items-center gap-2 text-[12.5px] text-[var(--stale)]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            Low retrieval confidence — verify claims against the linked files.
          </span>
        </div>
      )}

      {/* Grouped File Chips */}
      <div className="flex flex-wrap gap-2">
        {groupedFiles.map((group) => (
          <div
            key={group.path}
            className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-[12.5px]"
          >
            <FileCode className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
            <span className="font-mono text-[12px] text-[var(--text-primary)] truncate max-w-[220px]">
              {group.path}
            </span>

            <div className="flex items-center gap-1">
              {group.items.map(({ source, citationIndex }) => {
                const isSelected =
                  activeSource?.path === source.path &&
                  activeSource?.lines === source.lines;
                const scorePct =
                  typeof source.score === "number"
                    ? `${Math.round(source.score * 100)}% match`
                    : "Matched chunk";

                return (
                  <button
                    key={`${source.path}-${source.lines}-${citationIndex}`}
                    type="button"
                    onClick={() => onSelectSource?.(source)}
                    title={`${scorePct} · Click to inspect`}
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[11px] border transition-colors cursor-pointer",
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent)] font-medium"
                        : "border-[var(--border)] bg-[var(--surface-base)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <span>{source.lines}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Quiet Provenance Footer */}
      <div className="flex items-center justify-between pt-1 text-[12.5px] text-[var(--text-tertiary)]">
        <div className="flex items-center gap-2">
          <span>
            {sources.length} {sources.length === 1 ? "source" : "sources"}
          </span>
          {resolvedCommit && (
            <>
              <span>·</span>
              {commitUrl ? (
                <a
                  href={commitUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[12px] hover:text-[var(--text-primary)] transition-colors"
                >
                  <span>@{resolvedCommit.slice(0, 7)}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span className="font-mono text-[12px]">
                  @{resolvedCommit.slice(0, 7)}
                </span>
              )}
            </>
          )}
        </div>

        {answerText && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        )}
      </div>
    </div>
  );
}