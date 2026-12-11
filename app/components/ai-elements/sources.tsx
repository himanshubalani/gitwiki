import * as React from "react";
import { cn } from "@/lib/utils";
import { FileCode, ChevronRight, ExternalLink } from "lucide-react";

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
  onSelectSource?: (source: SourceItem) => void;
  className?: string;
}

export function Sources({ sources, onSelectSource, className }: SourcesProps) {
  if (!sources || sources.length === 0) return null;

  return (
    <div className={cn("mt-4 pt-3 border-t border-border/60", className)}>
      <div className="text-[11px] font-mono uppercase tracking-wider text-secondaryText mb-2 flex items-center justify-between">
        <span>Sources ({sources.length})</span>
        <span>Vector Match k=5</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {sources.map((src, i) => (
          <div
            key={`${src.path}-${src.lines}-${i}`}
            onClick={() => onSelectSource?.(src)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectSource?.(src);
              }
            }}
            className="flex items-center justify-between p-2 rounded-md bg-elevated hover:bg-primary-subtle/50 border border-border hover:border-primary/50 text-left transition-colors group cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FileCode className="w-3.5 h-3.5 text-primary shrink-0" />
              <div className="truncate">
                <p className="text-xs font-mono font-medium text-foreground truncate">
                  {src.path}
                </p>
                <p className="text-[10px] font-mono text-secondaryText flex items-center gap-1.5">
                  <span>{src.lines}</span>
                  {typeof src.score === "number" && (
                    <span className="text-primary/80">
                      · {Math.round(src.score * 100)}%
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-2">
              {src.url && (
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open exact lines on GitHub"
                  className="p-1 rounded hover:bg-card text-secondaryText hover:text-primary transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <ChevronRight className="w-3 h-3 text-secondaryText group-hover:text-primary" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}