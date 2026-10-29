"use client";

import { LayoutDashboard, Menu, UserRound, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Wordmark } from "@/components/brand/wordmark";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { isActivePath, type NavIcon, type NavSection } from "@/features/navigation/nav";
import { cn } from "@/lib/cn";

const ICONS: Record<NavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  profile: UserRound,
  users: Users,
};

type ShellUser = { name: string; email: string; roleLabel: string };

function Navigation({ sections, pathname }: { sections: NavSection[]; pathname: string }) {
  return (
    <nav aria-label="Menu principal" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wider text-muted">{section.title}</p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                      active ? "bg-canvas text-ink" : "text-muted hover:bg-canvas hover:text-ink",
                    )}
                  >
                    {active && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-full bg-brand" />}
                    <Icon aria-hidden="true" className="size-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserFooter({ user }: { user: ShellUser }) {
  return (
    <div className="border-t border-line p-3">
      <div className="px-3 py-2">
        <p className="truncate text-sm font-medium">{user.name || user.email}</p>
        <p className="truncate text-xs text-muted">{user.roleLabel}</p>
      </div>
      <SignOutButton />
    </div>
  );
}

export function AppShell({ sections, user, children }: { sections: NavSection[]; user: ShellUser; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);

  // Fecha o menu do celular ao navegar.
  if (open && openedAt !== pathname) {
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Computador: menu fixo */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-6">
          <Link href="/visao-geral" aria-label="WeMoove CRM, início">
            <Wordmark />
          </Link>
        </div>
        <Navigation sections={sections} pathname={pathname} />
        <UserFooter user={user} />
      </aside>

      {/* Celular: barra superior e menu deslizante */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <Link href="/visao-geral" aria-label="WeMoove CRM, início">
          <Wordmark />
        </Link>
        <button
          type="button"
          onClick={() => {
            setOpenedAt(pathname);
            setOpen(true);
          }}
          aria-expanded={open}
          aria-controls="menu-celular"
          className="flex size-10 items-center justify-center rounded-lg hover:bg-canvas"
        >
          <Menu aria-hidden="true" className="size-5" />
          <span className="sr-only">Abrir menu</span>
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/30 animate-fade-in"
          />
          <aside
            id="menu-celular"
            aria-label="Menu"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface animate-slide-in"
          >
            <div className="flex h-14 items-center justify-between px-4">
              <Wordmark />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex size-10 items-center justify-center rounded-lg hover:bg-canvas"
              >
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">Fechar menu</span>
              </button>
            </div>
            <Navigation sections={sections} pathname={pathname} />
            <UserFooter user={user} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
