import * as React from "react";
import ReactMarkdown from "react-markdown";
import { CodeBlock } from "./code-block";
import type { SourceItem } from "./sources";

// Matches exactly a CSS hex color (3/4/6/8 hex digits)
const HEX_EXACT_RE =
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

// Splits plain text on [path:lines] citations OR bare hex colors
const HEX_OR_CITE_RE =
  /(\[[^\]\s]+:L\d+(?:[–-]L?\d+)?\]|(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b)/g;

function ColorSwatch({ hex }: { hex: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-3 h-3 rounded-[3px] border border-black/15 dark:border-white/20 shrink-0"
      style={{ backgroundColor: hex }}
      title={hex}
    />
  );
}

interface MarkdownContentProps {
  content: string;
  sources?: SourceItem[];
  onSelectSource?: (source: SourceItem) => void;
  onSelectCitation?: (index: number) => void;
}

function renderWithCitations(
  node: React.ReactNode,
  sources?: SourceItem[],
  onSelectSource?: (source: SourceItem) => void,
  onSelectCitation?: (index: number) => void
): React.ReactNode {
  if (!sources?.length && !onSelectCitation) return node;

  return React.Children.map(node, (child) => {
    if (typeof child !== "string") return child;

    // Split on [path:lines] citations, [N] numeric citations, and bare hex colors
    const parts = child.split(
      /(\[[^\]\s]+:L\d+(?:[–-]L?\d+)?\]|\[\d+\]|(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b)/g
    );

    return parts.map((part, i) => {
      // Plain-text hex color
      if (HEX_EXACT_RE.test(part)) {
        return (
          <span
            key={i}
            className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border-soft)] font-mono text-[13px] text-[var(--text-primary)] align-baseline"
          >
            <ColorSwatch hex={part} />
            <span>{part}</span>
          </span>
        );
      }

      // [path:lines] citation
      const match = /^\[([^\]\s]+):(L\d+(?:[–-]L?\d+)?)\]$/.exec(part);
      if (match) {
        const [, citedPath, citedLines] = match;
        const basename = citedPath.split("/").pop() || citedPath;

        const matchedSource =
          sources?.find(
            (s) =>
              s.path === citedPath &&
              s.lines.replace("-", "–") === citedLines.replace("-", "–")
          ) || sources?.find((s) => s.path === citedPath);

        if (!matchedSource || !onSelectSource) {
          return (
            <code
              key={i}
              className="px-1.5 py-0.5 rounded bg-[var(--surface-raised)] font-mono text-[12px]"
            >
              {basename}:{citedLines}
            </code>
          );
        }

        return (
          <button
            key={i}
            type="button"
            onClick={() => onSelectSource(matchedSource)}
            title={`${citedPath} (${citedLines}) · Click to inspect`}
            className="inline-flex items-center align-baseline mx-0.5 px-1.5 py-0 rounded bg-[var(--surface-raised)] hover:bg-[var(--accent-subtle)] border border-[var(--border)] hover:border-[var(--accent)] font-mono text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            {basename}:{citedLines}
          </button>
        );
      }

      // [N] numeric citation
      const citationMatch = /^\[(\d+)\]$/.exec(part);
      if (citationMatch && onSelectCitation) {
        const num = Number(citationMatch[1]);
        return (
          <button
            key={i}
            type="button"
            onClick={() => onSelectCitation(num - 1)}
            className="inline-flex items-center justify-center align-baseline mx-0.5 px-1.5 py-0 rounded bg-(--surface-raised) hover:bg-(--accent-subtle) border border-(--border) hover:border-[var(--accent)] font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            title={`View source ${num}`}
          >
            {num}
          </button>
        );
      }

      return part;
    });
  });
}

export function MarkdownContent({
  content,
  sources,
  onSelectSource,
  onSelectCitation,
}: MarkdownContentProps) {
  return (
    <div className="prose-answer space-y-3 text-[15.5px] leading-[1.68] text-[var(--text-primary)]">
      <ReactMarkdown
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children }) {
            const match = /language-(\w+)/.exec(className || "");
            const text = String(children).replace(/\n$/, "");
            const isBlock = Boolean(match) || text.includes("\n");

            if (isBlock) {
              return <CodeBlock code={text} language={match?.[1] || "code"} />;
            }

            const trimmed = text.trim();
            const isHex = HEX_EXACT_RE.test(trimmed);

            return (
              <code className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[var(--surface-raised)] border border-[var(--border-soft)] font-mono text-[13px] text-[var(--text-primary)] align-baseline">
                {isHex && <ColorSwatch hex={trimmed} />}
                <span>{children}</span>
              </code>
            );
          },
          ul({ children }) {
            return <ul className="list-disc pl-5 space-y-1.5">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>;
          },
          li({ children }) {
            return <li>{renderWithCitations(children, sources, onSelectSource, onSelectCitation)}</li>;
          },
          p({ children }) {
            return (
              <p className="leading-[1.68]">
                {renderWithCitations(children, sources, onSelectSource, onSelectCitation)}
              </p>
            );
          },
          h1({ children }) {
            return (
              <h2 className="text-lg font-semibold tracking-tight pt-2">
                {children}
              </h2>
            );
          },
          h2({ children }) {
            return (
              <h3 className="text-base font-semibold tracking-tight pt-1.5">
                {children}
              </h3>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}