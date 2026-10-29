import Link from "next/link";

import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">Página não encontrada</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">O endereço não existe ou você não tem acesso a ele.</p>
        <Link href="/visao-geral" className={buttonClasses({ className: "mt-6" })}>
          Ir para a visão geral
        </Link>
      </div>
    </main>
  );
}
