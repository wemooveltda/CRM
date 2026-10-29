/** Resultado de uma Server Action, sempre baseado na resposta real do banco. */
export type ActionResult = { ok: true; message: string } | { ok: false; message: string; fieldErrors?: Record<string, string> };

type DbError = { code?: string; message?: string } | null | undefined;

// Mensagens que as funções do banco lançam em português, para a pessoa ler.
const OWN_MESSAGE_CODES = new Set(["P0001", "P0002", "22023"]);

/** Traduz um erro do Supabase/PostgREST em mensagem segura para exibir. */
export function dbErrorMessage(error: DbError, fallback = "Não foi possível salvar. Tente de novo."): string {
  if (!error) return fallback;
  const code = error.code ?? "";
  const message = error.message ?? "";
  if (OWN_MESSAGE_CODES.has(code) && message) return message;
  if (code === "42501") {
    // Mensagens nossas (em português) vs. mensagens técnicas do PostgreSQL.
    return /^(new row violates|permission denied)/i.test(message) || !message
      ? "Você não tem permissão para esta ação."
      : message;
  }
  if (code === "23505") return "Este registro já existe.";
  if (code === "23514") return "Algum valor informado não é aceito. Confira os campos.";
  return fallback;
}
