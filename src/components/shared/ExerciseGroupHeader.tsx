/**
 * Cabeçalho do bi-set/tri-set para o aluno (plano de treino e prévia do coach).
 * Os cards do grupo ficam colados embaixo dele (ver groupCardClass).
 */
import { Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { groupLabel, type GroupInfo } from "@/lib/exerciseGroups";

export function ExerciseGroupHeader({ size, rest, between, className }: { size: number; rest?: string | null; between?: string | null; className?: string }) {
  return (
    <div className={cn("rounded-t-lg border border-b-0 border-primary/50 bg-primary/10 px-3 py-2", className)} data-testid="student-biset-header">
      <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-primary">
        <Link2 className="w-3.5 h-3.5" aria-hidden="true" /> {groupLabel(size)}
      </p>
      <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
        {between ? (
          <>
            Faça os {size} exercícios juntos: <b className="text-foreground">{between}</b> de descanso entre eles
            {rest ? <> e <b className="text-foreground">{rest}</b> para começar de novo.</> : " e descanse depois do último para começar de novo."}
          </>
        ) : (
          <>
            Faça os {size} em sequência, sem descanso entre eles.
            {rest ? <> Descanse <b className="text-foreground">{rest}</b> depois do último e repita.</> : " Descanse depois do último e repita."}
          </>
        )}
      </p>
    </div>
  );
}

/** Classes do card de um exercício dentro do grupo (cola os cards e o cabeçalho). */
export function groupCardClass(group: GroupInfo | null): string {
  if (!group) return "";
  const last = group.pos === group.size - 1;
  return cn("!mt-0 border-primary/50 border-x border-t", last ? "rounded-t-none rounded-b-lg" : "rounded-none border-b-0", group.pos > 0 && "border-t-primary/20");
}

/** Número do exercício no grupo (1, 2…) no lugar do "•". */
export function GroupBadge({ group }: { group: GroupInfo | null }) {
  if (!group) return <span className="mt-0.5">•</span>;
  return (
    <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-black text-primary-foreground" aria-label={`Exercício ${group.pos + 1} de ${group.size} do ${groupLabel(group.size)}`}>
      {group.pos + 1}
    </span>
  );
}
