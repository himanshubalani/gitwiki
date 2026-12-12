import * as React from "react";
import { cn } from "@/lib/utils";

export function Conversation({
  children,
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col h-full w-full overflow-y-auto", className)}>
      {children}
    </div>
  );
}

export function ConversationContent({
  children,
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("w-full p-4 md:p-6 space-y-6", className)}>
      {children}
    </div>
  );
}
