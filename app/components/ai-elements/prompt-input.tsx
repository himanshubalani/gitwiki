import * as React from "react";
import { ArrowUp } from "lucide-react";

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
    <div className="relative rounded-xl border border-[var(--border)] bg-[var(--surface-input)] p-3 shadow-xs focus-within:border-(--border-strong) focus-within:ring-2 focus-within:ring-[var(--accent)]/15 transition-all">
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || "Ask a question about this repository..."}
        rows={2}
        className="w-full resize-none bg-transparent text-[15px] font-sans text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />
      <div className="flex items-center justify-between pt-2 text-[12px] text-[var(--text-muted)]">
        <span>Shift + Enter for new line</span>
        <button
          type="button"
          onClick={submitCurrent}
          disabled={disabled || !value.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--accent-foreground)] disabled:opacity-40 hover:opacity-90 transition-opacity cursor-pointer"
        >
          <span>Ask</span>
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}