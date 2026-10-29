import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type Tone = "neutral" | "brand" | "success" | "muted";

const TONES: Record<Tone, string> = {
  neutral: "bg-canvas text-ink",
  brand: "bg-brand text-ink",
  success: "bg-success-soft text-success",
  muted: "bg-canvas text-muted",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}
