"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[CRM] erro inesperado", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">
          Não foi possível carregar esta página. Nenhuma alteração foi feita. Tente de novo; se o erro continuar, avise o
          administrador.
        </p>
        <Button className="mt-6" onClick={() => retry()}>
          Tentar de novo
        </Button>
      </div>
    </main>
  );
}
