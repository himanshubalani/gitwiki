"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { User, Copy, Check } from "lucide-react";

export interface MessageProps extends React.HTMLAttributes<HTMLDivElement> {
  role: "user" | "assistant" | "system";
  copyText?: string;
}

function extractText(children: React.ReactNode): string | null {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) {
    const combined = children.map(extractText).filter(Boolean).join("");
    return combined.length > 0 ? combined : null;
  }
  if (React.isValidElement(children)) {
    const props = children.props as { children?: React.ReactNode; content?: string };
    if (typeof props?.content === "string") return props.content;
    if (props?.children) return extractText(props.children);
  }
  return null;
}

export function Message({
  role,
  children,
  copyText,
  className,
  ...props
}: MessageProps) {
  const isUser = role === "user";
  const [copied, setCopied] = React.useState(false);

  const textToCopy = copyText ?? extractText(children);

  const handleCopy = () => {
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-4 transition-all text-xs",
        isUser
          ? "ml-8 md:ml-16 bg-elevated border-border"
          : "mr-4 md:mr-12 bg-card border-border shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
        className
      )}
      {...props}
    >
      {/* Sender Header */}
      <div className="flex items-center justify-between border-b border-border/60 pb-2 text-[11px] font-mono">
        <div className="flex items-center gap-2">
          {isUser ? (
            <>
              <User className="w-3.5 h-3.5 text-secondaryText" />
              <span className="font-semibold text-foreground uppercase tracking-wider">
                Operator
              </span>
            </>
          ) : (
            <>
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="font-semibold text-primary uppercase tracking-wider">
                GitWiki AI
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-[10px] text-secondaryText hover:text-foreground transition-colors"
          title="Copy"
        >
          {copied ? (
            <Check className="w-3 h-3 text-primary" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          <span>{copied ? "COPIED" : "COPY"}</span>
        </button>
      </div>

      {/* Body (rendered once) */}
      <div className="font-sans leading-relaxed text-foreground">{children}</div>
    </div>
  );
}