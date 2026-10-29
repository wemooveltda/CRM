import { cn } from "@/lib/cn";

/**
 * Assinatura provisória em texto. O logotipo oficial ainda não foi enviado:
 * quando estiver em public/brand/, troque este componente por um <Image>
 * com o arquivo original, sem redesenhá-lo.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1.5 font-semibold tracking-tight text-ink", className)}>
      <span className="text-lg">WeMoove</span>
      <span className="rounded bg-brand px-1.5 py-px text-[0.6875rem] font-bold uppercase tracking-wider">CRM</span>
    </span>
  );
}
