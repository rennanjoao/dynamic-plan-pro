/**
 * EnergyBaseCard — base calórica do aluno em cima da dieta e dos macros.
 *
 * Mostra o basal (TMB), o gasto estimado com os treinos da semana e a
 * sugestão de macros por kg (2 g de proteína, 1 g de gordura, 4 g de carbo).
 * "Usar" preenche a meta de macros; o coach ajusta fino depois.
 */
import { ArrowDownToLine, Check, Flame } from "lucide-react";
import { toast } from "sonner";
import type { ProtocolPayload } from "@/lib/protocolSchema";
import type { StudentContext } from "@/lib/studentContext";
import { computeEnergyBase, DEFAULT_G_PER_KG, activityLabel, trainingDaysOf } from "@/lib/energyBase";
import { Button } from "@/components/ui/button";
import { Private } from "@/components/coach/PrivacyMode";
import { cn } from "@/lib/utils";


const fmt = (n: number) => n.toLocaleString("pt-BR");

export function EnergyBaseCard({
  ctx, payload, setPayload, compact = false,
}: {
  ctx: StudentContext | null | undefined;
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  compact?: boolean;
}) {
  if (!ctx) return null;
  const trainingDays = trainingDaysOf(payload);
  const base = computeEnergyBase(ctx, trainingDays);
  const m = payload.macros;
  const s = base.suggestion;
  const inUse = !!s && m.protein === s.protein && m.fat === s.fat && m.carbs === s.carbs;

  const apply = () => {
    if (!s) return;
    const before = payload;
    setPayload({ ...payload, macros: { ...m, protein: s.protein, fat: s.fat, carbs: s.carbs, calories: s.calories } });
    toast.success(`Meta preenchida: ${fmt(s.calories)} kcal (2/1/4 g/kg).`, {
      action: { label: "Desfazer", onClick: () => setPayload(before) },
    });
  };

  return (
    <div
      className={cn(
        "rounded-lg border border-primary/25 bg-primary/5 text-[11px] text-foreground/85",
        compact ? "px-2.5 py-1.5" : "px-3 py-2.5",
      )}
      data-testid="energy-base"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
          <Flame className="w-3.5 h-3.5 text-primary" aria-hidden="true" /> Base do aluno
        </span>
        {ctx.weightKg != null ? (
          <Private>{ctx.weightKg.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg</Private>
        ) : (
          <span className="text-amber-600 dark:text-amber-400">sem peso na anamnese ou no check-in</span>
        )}
        {base.bmr != null ? (
          <>
            <span>Basal <b className="text-foreground" data-testid="energy-bmr">~{fmt(base.bmr)}</b> kcal</span>
            <span title={`Basal × ${base.factor.toString().replace(".", ",")} (${trainingDays} treinos/semana, nível ${activityLabel(trainingDays)})`}>
              Gasto <b className="text-foreground" data-testid="energy-tdee">~{fmt(base.tdee!)}</b> kcal
              <span className="text-muted-foreground"> ({trainingDays} treinos/sem)</span>
            </span>
          </>
        ) : (
          base.missing.length > 0 && ctx.weightKg != null && (
            <span className="text-muted-foreground">Basal: falta {base.missing.join(", ")} na anamnese</span>
          )
        )}
      </div>

      {s && (
        <div className={cn("flex flex-wrap items-center justify-between gap-2", compact ? "mt-1" : "mt-2")}>
          <span data-testid="energy-suggestion">
            {DEFAULT_G_PER_KG.protein}/{DEFAULT_G_PER_KG.fat}/{DEFAULT_G_PER_KG.carbs} g/kg:{" "}
            <b className="text-foreground">P {s.protein}g · G {s.fat}g · C {s.carbs}g = {fmt(s.calories)} kcal</b>
            {base.tdee != null && (
              <span className="text-muted-foreground">
                {" "}({s.calories >= base.tdee ? "+" : "−"}{fmt(Math.abs(s.calories - base.tdee))} vs. gasto)
              </span>
            )}
          </span>
          {inUse ? (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> em uso
            </span>
          ) : (
            <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] gap-1" onClick={apply} data-testid="energy-apply">
              <ArrowDownToLine className="w-3 h-3" aria-hidden="true" /> Usar na meta
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default EnergyBaseCard;
