"use client";

import * as React from "react";
import { ArrowUp, ChevronDown, Sparkles } from "lucide-react";

interface PromptInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  disabled?: boolean;
}

export function PromptInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
}: PromptInputProps) {
  const submitCurrent = () => {
    if (disabled || !value.trim()) return;
    onSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.repeat || disabled) return;
      submitCurrent();
    }
  };

  return (
    <div className="relative rounded-xl border border-(--border) bg-(--surface-input) p-3 shadow-xs focus-within:border-(--border-strong) focus-within:ring-2 focus-within:ring-(--accent)/15 transition-all">
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || "Ask a question about this repository..."}
        rows={2}
        className="w-full resize-none bg-transparent text-[15px] font-sans text-(--text-primary) placeholder:text-(--text-muted) focus:outline-none"
      />
      <div className="flex items-center justify-between pt-2 text-[12px] text-(--text-muted)">
        <span>Shift + Enter for new line</span>

        <div className="flex items-center gap-2">
          {/* Disabled Model Selector with Hover Tooltip */}
          <div className="relative group">
            <button
              type="button"
              disabled
              aria-label="gpt-5.6-luna (Model Selector coming soon)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-(--border) bg-(--surface-raised) px-2.5 py-1.5 font-mono text-[12px] text-(--text-secondary) opacity-65 cursor-not-allowed select-none"
            >
              <Sparkles className="w-3 h-3 text-(--text-tertiary)" />
              <span>gpt-5.6-luna</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>

            <div
              role="tooltip"
              className="pointer-events-none absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-md border border-(--border) bg-(--surface-raised) px-2.5 py-1 text-[11.5px] font-medium text-(--text-primary) shadow-md opacity-0 transition-opacity duration-150 group-hover:opacity-100 z-20"
            >
              Model Selector coming soon
            </div>
          </div>

          <button
            type="button"
            onClick={submitCurrent}
            disabled={disabled || !value.trim()}
            className="inline-flex items-center gap-0.5 rounded-3xl bg-(--accent) px-3.5 py-2 text-[15px] font-medium text-(--accent-foreground) disabled:opacity-50 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <ArrowUp className="w-5.5 h-5.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
