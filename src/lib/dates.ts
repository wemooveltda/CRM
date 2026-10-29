/** Fuso padrão do CRM (também gravado em app_settings.timezone). */
export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

function offsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Início e fim (exclusivo) do dia de `at` no fuso informado, em UTC. */
export function dayBounds(at: Date, timeZone = DEFAULT_TIME_ZONE): { start: Date; end: Date } {
  const local = new Date(at.getTime() + offsetMinutes(at, timeZone) * 60000);
  const midnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const start = new Date(midnightUtc - offsetMinutes(new Date(midnightUtc), timeZone) * 60000);
  const nextMidnight = midnightUtc + 24 * 60 * 60000;
  const end = new Date(nextMidnight - offsetMinutes(new Date(nextMidnight), timeZone) * 60000);
  return { start, end };
}
