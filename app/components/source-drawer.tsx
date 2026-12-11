"use client";

import * as React from "react";
import { X, ExternalLink, FileText, Code2 } from "lucide-react";
import type { SourceItem } from "@/components/ai-elements/sources";
import { MarkdownContent } from "@/components/ai-elements/markdown-content";

interface SourceDrawerProps {
  source: SourceItem | null;
  onClose: () => void;
}

export function SourceDrawer({ source, onClose }: SourceDrawerProps) {
  const [renderMarkdown, setRenderMarkdown] = React.useState(false);

  React.useEffect(() => {
    setRenderMarkdown(false);
  }, [source?.path, source?.lines]);

  if (!source) return null;

  const isMarkdown = /\.(md|mdx)$/i.test(source.path);
  const startLine = source.startLine ?? 1;
  const lines = (source.snippet || "// No snippet available.").split("\n");

  return (
    <>
      {/* Backdrop for tablet/mobile overlay */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/20 z-30 xl:hidden"
        aria-hidden="true"
      />

      <aside
        aria-label="Source code inspector"
        className="fixed bottom-0 left-0 right-0 h-[72vh] md:top-14 md:bottom-0 md:left-auto md:right-0 md:h-auto md:w-[420px] xl:static xl:w-[420px] xl:shrink-0 z-40 flex flex-col bg-[var(--surface-base)] border-t md:border-t-0 md:border-l border-[var(--border)] shadow-xl xl:shadow-none rounded-t-2xl md:rounded-none"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-soft)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="font-mono text-[13px] font-medium text-[var(--text-primary)] truncate">
              {source.path}
            </div>
            <div className="flex items-center gap-2 text-[12px] text-[var(--text-tertiary)] font-mono">
              <span>{source.lines}</span>
              {source.commitSha && (
                <>
                  <span>·</span>
                  <span>@{source.commitSha.slice(0, 7)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)] transition-colors"
                title="Open on GitHub"
              >
                <span>GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {isMarkdown && (
              <button
                type="button"
                onClick={() => setRenderMarkdown((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors"
                title={renderMarkdown ? "View raw source" : "Render Markdown"}
              >
                {renderMarkdown ? (
                  <>
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Raw</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors"
              aria-label="Close source drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable source body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
          {renderMarkdown && isMarkdown ? (
            <div className="min-h-full">
              <MarkdownContent content={source.snippet || ""} />
            </div>
          ) : (
            <div className="min-w-0 rounded-lg border border-[var(--border-soft)] bg-[var(--surface-raised)] py-2 font-mono text-[12px] leading-[1.6]">
              {lines.map((line, i) => {
                const lineNum = startLine + i;
                return (
                  <div
                    key={lineNum}
                    className="flex px-3 hover:bg-[var(--accent-subtle)]/40 transition-colors"
                  >
                    <span className="w-10 shrink-0 select-none text-right pr-3 text-[var(--text-muted)]">
                      {lineNum}
                    </span>
                    <span className="flex-1 whitespace-pre-wrap break-words text-[var(--text-primary)]">
                      {line || " "}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}