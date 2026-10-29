"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";

import { cn } from "@/lib/cn";

import { signOut } from "../actions/sign-out";

function Submit({ className }: { className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-60",
        className,
      )}
    >
      <LogOut aria-hidden="true" className="size-4" />
      {pending ? "Saindo..." : "Sair"}
    </button>
  );
}

export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOut}>
      <Submit className={className} />
    </form>
  );
}
