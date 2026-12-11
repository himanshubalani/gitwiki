import * as React from "react";
import { Check, Copy } from "lucide-react";

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  lines?: string;
}

export function CodeBlock({
  code,
  language = "typescript",
  filename,
  lines,
}: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] overflow-hidden font-mono text-[12.5px] max-w-full">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-soft)] text-[11.5px] text-[var(--text-tertiary)]">
        <div className="flex items-center gap-2 truncate">
          <span className="font-medium text-[var(--text-secondary)]">
            {filename || language}
          </span>
          {lines && <span>{lines}</span>}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors shrink-0"
          title="Copy snippet"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="p-3 overflow-x-auto leading-relaxed text-[var(--text-primary)]">
        <pre className="m-0">{code}</pre>
      </div>
    </div>
  );
}