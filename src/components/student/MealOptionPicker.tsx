import { cn } from "@/lib/utils";

/**
 * Seletor da opção da refeição. Cada opção é uma refeição COMPLETA (carboidrato + proteína +
 * gordura): o aluno escolhe uma e come tudo da lista. Só aparece quando há mais de uma opção.
 */
export default function MealOptionPicker({
  labels, selected, onSelect,
}: {
  labels: string[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="space-y-2" data-testid="meal-option-picker">
      <div role="radiogroup" aria-label="Escolha a opção da refeição" className="grid grid-cols-2 gap-2">
        {labels.map((label, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={i === selected}
            onClick={() => onSelect(i)}
            className={cn(
              "min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors",
              i === selected
                ? "border-primary bg-primary/10"
                : "border-white/10 bg-white/[0.03] hover:border-white/20",
            )}
          >
            <span className={cn(
              "block text-[11px] font-bold uppercase tracking-wider",
              i === selected ? "text-primary" : "text-muted-foreground",
            )}>
              Opção {i + 1}
            </span>
            {label && (
              <span className="block text-[13px] font-bold leading-tight text-foreground line-clamp-2 break-words">
                {label}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="text-[12px] leading-snug text-muted-foreground">
        <strong className="text-foreground">Cada opção é uma refeição completa.</strong> Coma tudo da lista.
      </p>
    </div>
  );
}
