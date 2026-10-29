/**
 * Para onde ir depois do login. Só aceita caminhos internos do app,
 * para que ninguém use o link de login para levar a outro site.
 */
export function safeNextPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
