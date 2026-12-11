"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface MessageProps extends React.HTMLAttributes<HTMLDivElement> {
  role: "user" | "assistant" | "system";
}

export function Message({
  role,
  children,
  className,
  ...props
}: MessageProps) {
  const isUser = role === "user";

  if (isUser) {
    return (
      <div className={cn("flex justify-end", className)} {...props}>
        <div className="max-w-[80%] rounded-2xl bg-[var(--surface-raised)] border border-[var(--border-soft)] px-4 py-2.5 text-[15px] leading-relaxed text-[var(--text-primary)]">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn("w-full max-w-[72ch] space-y-3 text-[var(--text-primary)]", className)}
      {...props}
    >
      {children}
    </div>
  );
}