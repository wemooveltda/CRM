import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shell/page-header";
import { Notice } from "@/components/ui/notice";
import { requireMember } from "@/features/auth/data/require-member";
import { getOverview, type Overview } from "@/features/overview/data/get-overview";

export const metadata: Metadata = { title: "Visão geral" };

function Metric({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export default async function OverviewPage({ searchParams }: PageProps<"/visao-geral">) {
  const member = await requireMember();
  const params = await searchParams;
  const isAdmin = member.role === "admin";

  let overview: Overview | null = null;
  try {
    overview = await getOverview(member);
  } catch (error) {
    console.error("[CRM] visão geral", error);
  }

  const firstName = member.fullName.split(" ")[0];
  const totalOpen = overview?.stages.filter((stage) => !stage.isWon).reduce((sum, stage) => sum + stage.count, 0) ?? 0;

  return (
    <>
      <PageHeader
        title={firstName ? `Olá, ${firstName}` : "Visão geral"}
        description={isAdmin ? "Resumo de toda a operação comercial." : "Resumo dos seus leads e retornos."}
      />

      {params.senha === "atualizada" && (
        <Notice tone="success" className="mb-6">
          Senha salva.
        </Notice>
      )}

      {!overview ? (
        <Notice tone="error">
          Não foi possível carregar os indicadores agora. Atualize a página; se o erro continuar, avise o administrador.
        </Notice>
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="funil-titulo">
            <h2 id="funil-titulo" className="mb-3 text-sm font-medium text-muted">
              {isAdmin ? "Leads por etapa" : "Seus leads por etapa"}
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {overview.stages.map((stage) => (
                <Metric
                  key={stage.key}
                  label={stage.name}
                  value={stage.count}
                  hint={stage.isWon ? "Vendas registradas" : undefined}
                />
              ))}
            </div>
            {totalOpen === 0 && (
              <p className="mt-3 text-sm text-muted">
                Nenhum lead em aberto ainda. A entrada de leads (cadastro manual e integrações) chega nas próximas fases.
              </p>
            )}
          </section>

          <section aria-labelledby="tarefas-titulo">
            <h2 id="tarefas-titulo" className="mb-3 text-sm font-medium text-muted">
              Retornos
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metric label="Para hoje" value={overview.tasksDueToday} />
              <Metric label="Atrasados" value={overview.tasksOverdue} />
              {overview.activeSellers !== null && (
                <div className="rounded-xl border border-line bg-surface p-4">
                  <p className="text-sm text-muted">Vendedores ativos</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{overview.activeSellers}</p>
                  <Link href="/admin/usuarios" className="mt-1 inline-block text-xs font-medium underline-offset-4 hover:underline">
                    Gerenciar
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
