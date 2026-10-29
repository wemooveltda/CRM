import "server-only";

import type { ActiveMember } from "@/features/auth/data/require-member";
import { dayBounds } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type StageCount = { key: string; name: string; isWon: boolean; count: number };

export type Overview = {
  stages: StageCount[];
  tasksDueToday: number;
  tasksOverdue: number;
  activeSellers: number | null;
};

/**
 * Contagens da visão geral. As consultas rodam sob a RLS: o vendedor recebe
 * só os próprios números e o administrador, os de toda a operação.
 * Lança erro se alguma consulta falhar (nunca devolve zero no lugar do erro).
 */
export async function getOverview(member: ActiveMember, now = new Date()): Promise<Overview> {
  const supabase = await createClient();

  const { data: stages, error: stagesError } = await supabase
    .from("pipeline_stages")
    .select("key, name, is_won, position")
    .eq("is_active", true)
    .order("position");
  if (stagesError) throw new Error("Falha ao carregar as etapas do funil.", { cause: stagesError });

  const leadCount = (stageKey: string, isWon: boolean) => {
    const query = supabase.from("leads").select("id", { count: "exact", head: true }).eq("stage_key", stageKey);
    // Etapas abertas mostram o que está em andamento; a de venda, o total fechado.
    return isWon ? query.eq("status", "won") : query.eq("status", "open");
  };

  const { start, end } = dayBounds(now);
  const pendingTasks = () =>
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "pending");

  const [stageResults, dueToday, overdue, sellers] = await Promise.all([
    Promise.all(stages.map((stage) => leadCount(stage.key, stage.is_won))),
    pendingTasks().gte("due_at", start.toISOString()).lt("due_at", end.toISOString()),
    pendingTasks().lt("due_at", now.toISOString()),
    member.role === "admin" ? countActiveSellers() : Promise.resolve(null),
  ]);

  const failed = [...stageResults, dueToday, overdue].find((result) => result.error);
  if (failed?.error) throw new Error("Falha ao carregar os indicadores.", { cause: failed.error });

  return {
    stages: stages.map((stage, index) => ({
      key: stage.key,
      name: stage.name,
      isWon: stage.is_won,
      count: stageResults[index].count ?? 0,
    })),
    tasksDueToday: dueToday.count ?? 0,
    tasksOverdue: overdue.count ?? 0,
    activeSellers: sellers,
  };

  async function countActiveSellers(): Promise<number> {
    const [{ data: roles, error: rolesError }, { data: profiles, error: profilesError }] = await Promise.all([
      supabase.from("user_roles").select("user_id").eq("role", "seller"),
      supabase.from("profiles").select("id").eq("is_active", true),
    ]);
    if (rolesError || profilesError) {
      throw new Error("Falha ao contar os vendedores.", { cause: rolesError ?? profilesError });
    }
    const active = new Set(profiles.map((profile) => profile.id));
    return roles.filter((role) => active.has(role.user_id)).length;
  }
}
