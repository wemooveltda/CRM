type AuthErrorLike = { status?: number; code?: string; message?: string; name?: string };

export type AuthAction = "login" | "recover" | "new-password";

const GENERIC: Record<AuthAction, string> = {
  login: "Não foi possível entrar agora. Tente de novo.",
  recover: "Não foi possível enviar o e-mail agora. Tente de novo.",
  "new-password": "Não foi possível salvar a nova senha. Tente de novo.",
};

/** Aceita o erro do Supabase ou qualquer exceção lançada (ex.: rede, configuração). */
function normalize(error: unknown): AuthErrorLike {
  if (!error || typeof error !== "object") return {};
  const { status, code, message, name } = error as Record<string, unknown>;
  return {
    status: typeof status === "number" ? status : undefined,
    code: typeof code === "string" ? code : undefined,
    message: typeof message === "string" ? message : undefined,
    name: typeof name === "string" ? name : undefined,
  };
}

function shortCode({ code, status, name }: AuthErrorLike): string | null {
  if (code) return code;
  if (status) return `HTTP ${status}`;
  if (name && name !== "Error") return name;
  return null;
}

function isNetworkError({ name, message = "", status }: AuthErrorLike): boolean {
  return (
    name === "AuthRetryableFetchError" ||
    status === 0 ||
    /failed to fetch|fetch failed|load failed|networkerror|network request failed/i.test(message)
  );
}

/** Traduz os erros do Supabase Auth em mensagens para a pessoa. */
export function authErrorMessage(rawError: unknown, action: AuthAction): string {
  const error = normalize(rawError);
  const code = error.code ?? "";
  const message = error.message ?? "";

  if (message.startsWith("Supabase não configurado")) {
    return "O CRM está sem a configuração do servidor. Avise o administrador.";
  }
  if (isNetworkError(error)) {
    return "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
  }
  if (/invalid api key|no api key/i.test(message) || code === "invalid_api_key") {
    return "O CRM não conseguiu se identificar no servidor (chave inválida). Avise o administrador.";
  }
  if (error.status === 429 || code.includes("rate_limit")) {
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  }

  switch (code) {
    case "invalid_credentials":
      return "E-mail ou senha incorretos.";
    case "email_not_confirmed":
      return "Seu acesso ainda não foi confirmado. Use o link do convite enviado por e-mail.";
    case "user_banned":
      return "Seu acesso está desativado. Fale com o administrador.";
    case "weak_password":
      return "Senha fraca. Use pelo menos 8 caracteres, com letras e números.";
    case "same_password":
      return "A nova senha precisa ser diferente da atual.";
    case "email_address_invalid":
    case "validation_failed":
      return "Confira o e-mail digitado.";
    case "session_not_found":
    case "session_expired":
      return "Sua sessão expirou. Peça um novo link.";
  }

  const shown = shortCode(error);
  return shown ? `${GENERIC[action]} (código: ${shown})` : GENERIC[action];
}

/** Registra o erro no console para diagnóstico, sem dados pessoais (e-mail, senha). */
export function logAuthError(action: AuthAction, rawError: unknown): void {
  const { code, status, name, message } = normalize(rawError);
  console.error(`[CRM auth] ${action} falhou`, { code, status, name, message });
}

/** Mensagens para quem volta de um link de e-mail (?erro=...). */
export function linkErrorMessage(value: unknown): string | null {
  if (value === "link") return "Esse link expirou ou já foi usado. Peça um novo link.";
  if (value === "logout") return "Não foi possível encerrar a sessão no servidor. Tente sair de novo.";
  return null;
}
