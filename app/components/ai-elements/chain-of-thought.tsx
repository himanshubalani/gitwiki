"use client";

import * as React from "react";
import { ChevronDown, Check, Loader2, Circle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepStatus = "complete" | "active" | "pending" | "error";

interface ChainOfThoughtContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const ChainOfThoughtContext = React.createContext<ChainOfThoughtContextValue>({
  open: true,
  setOpen: () => {},
});

interface ChainOfThoughtProps {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

export function ChainOfThought({
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  className,
  children,
}: ChainOfThoughtProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen: React.Dispatch<React.SetStateAction<boolean>> = (val) => {
    const next = typeof val === "function" ? val(open) : val;
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <ChainOfThoughtContext.Provider value={{ open, setOpen }}>
      <div className={cn("w-full text-[13px]", className)}>{children}</div>
    </ChainOfThoughtContext.Provider>
  );
}

interface ChainOfThoughtHeaderProps {
  children?: React.ReactNode;
  className?: string;
}

export function ChainOfThoughtHeader({
  children,
  className,
}: ChainOfThoughtHeaderProps) {
  const { open, setOpen } = React.useContext(ChainOfThoughtContext);

  return (
    <button
      type="button"
      onClick={() => setOpen((prev) => !prev)}
      className={cn(
        "flex items-center gap-2 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors",
        className
      )}
    >
      <ChevronDown
        className={cn(
          "w-3.5 h-3.5 text-[var(--text-tertiary)] transition-transform duration-150",
          !open && "-rotate-90"
        )}
      />
      <span>{children || "Indexing pipeline"}</span>
    </button>
  );
}

export function ChainOfThoughtContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { open } = React.useContext(ChainOfThoughtContext);
  if (!open) return null;

  return (
    <div
      className={cn(
        "mt-2 ml-1.5 pl-4 border-l border-[var(--border)] space-y-3",
        className
      )}
    >
      {children}
    </div>
  );
}

interface ChainOfThoughtStepProps {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  description?: string;
  status?: StepStatus;
  children?: React.ReactNode;
}

export function ChainOfThoughtStep({
  icon: Icon,
  label,
  description,
  status = "pending",
  children,
}: ChainOfThoughtStepProps) {
  return (
    <div className="relative flex items-start gap-2.5">
      <div className="mt-0.5 shrink-0">
        {status === "complete" && (
          <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
        )}
        {status === "active" && (
          <Loader2 className="w-3.5 h-3.5 text-[var(--accent)] animate-spin" />
        )}
        {status === "pending" && (
          <Circle className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        )}
        {status === "error" && (
          <AlertCircle className="w-3.5 h-3.5 text-[var(--error)]" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          {Icon && <Icon className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />}
          <span
            className={cn(
              "text-[13px] font-medium",
              status === "pending"
                ? "text-[var(--text-tertiary)]"
                : status === "error"
                ? "text-[var(--error)]"
                : "text-[var(--text-primary)]"
            )}
          >
            {label}
          </span>
        </div>
        {description && (
          <p className="text-[12.5px] text-[var(--text-tertiary)]">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

export function ChainOfThoughtSearchResults({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="flex flex-wrap gap-1.5 pt-1">{children}</div>;
}

export function ChainOfThoughtSearchResult({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--surface-raised)] border border-[var(--border-soft)] font-mono text-[11px] text-[var(--text-secondary)]">
      {children}
    </span>
  );
}