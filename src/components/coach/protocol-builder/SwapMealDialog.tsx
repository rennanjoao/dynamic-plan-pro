// "Trocar por refeição salva": o coach escolhe um modelo, vê como fica (quantidades já ajustadas
// para os macros da refeição atual) e só então troca. O cálculo está em src/lib/mealSwapAdjust.ts.
import { useMemo, useState } from "react";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { calcMealMacros, type Macros } from "@/lib/macroCalc";
import {
  buildSwappedMeal, hasFoods, type KeptReason, type SwapResult,
} from "@/lib/mealSwapAdjust";

/* eslint-disable @typescript-eslint/no-explicit-any */

const KEPT_REASON: Record<KeptReason, string> = {
  vegetable: "legume/verdura: não mexi",
  low_kcal: "quase sem caloria: não mexi",
  no_table: "fora da tabela: não entra na conta",
  no_quantity: "sem peso conhecido: não entra na conta",
  manual: "macros digitados à mão: não mexi",
};

const ROWS: Array<{ key: "protein" | "carbs" | "fat" | "kcal"; label: string; tolerance: (target: number) => number }> = [
  { key: "protein", label: "Proteína (g)", tolerance: () => 3 },
  { key: "carbs", label: "Carbo (g)", tolerance: () => 3 },
  { key: "fat", label: "Gordura (g)", tolerance: () => 2 },
  { key: "kcal", label: "Kcal", tolerance: (t) => t * 0.05 },
];

const isFar = (value: number, target: number, tolerance: number) => Math.abs(value - target) > tolerance + 1e-9;

interface Props {
  /** Refeição que vai ser trocada; null = fechado. */
  meal: any | null;
  mealLabel: string;
  templates: any[];
  loading: boolean;
  onClose: () => void;
  onConfirm: (result: SwapResult, templateName: string) => void;
}

export function SwapMealDialog({ meal, mealLabel, templates, loading, onClose, onConfirm }: Props) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = meal ? templates.find((t) => t.id === chosenId) ?? null : null;
  const result = useMemo(() => (meal && chosen ? buildSwappedMeal(meal, chosen.meal_data) : null), [meal, chosen]);

  const close = () => { setChosenId(null); onClose(); };

  return (
    <Dialog open={!!meal} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-[520px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Trocar “{mealLabel}”</DialogTitle>
          <DialogDescription className="text-xs">
            {result
              ? "Nome e horário continuam. Confira antes de trocar."
              : "Escolha a refeição salva. As quantidades são ajustadas para os macros da refeição atual."}
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          loading ? (
            <p className="text-xs text-muted-foreground italic text-center py-8">Carregando refeições salvas…</p>
          ) : templates.length === 0 ? (
            <p className="text-xs text-muted-foreground italic text-center py-8">
              Nenhuma refeição salva ainda — use ⋯ → "Salvar como modelo" em uma refeição.
            </p>
          ) : (
            <div className="space-y-2 py-2">
              {templates.map((t) => {
                const mm = calcMealMacros(t.meal_data);
                const usable = hasFoods(t.meal_data);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!usable}
                    onClick={() => setChosenId(t.id)}
                    className="w-full text-left bg-card border border-border rounded-lg p-3 hover:border-primary/50 transition-colors disabled:opacity-50 disabled:hover:border-border"
                  >
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <p className="text-sm font-semibold text-foreground">{t.name}</p>
                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground shrink-0">{t.kind}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {usable
                        ? `Como foi salva: ${Math.round(mm.kcal)} kcal · ${Math.round(mm.protein)}p · ${Math.round(mm.carbs)}c · ${Math.round(mm.fat)}g`
                        : "Modelo sem alimentos"}
                    </p>
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <SwapPreview
            result={result}
            templateName={chosen.name}
            onBack={() => setChosenId(null)}
            onConfirm={() => { setChosenId(null); onConfirm(result, chosen.name); }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SwapPreview({ result, templateName, onBack, onConfirm }: {
  result: SwapResult; templateName: string; onBack: () => void; onConfirm: () => void;
}) {
  const { before, after, adjusted, changes, kept, currentUncounted, staleSwaps, meal } = result;
  const several = after.length > 1;
  const hasTarget = before.protein + before.carbs + before.fat >= 1;
  const misses = hasTarget && after.some((m) => ROWS.some((r) => isFar(m[r.key], before[r.key], r.tolerance(before[r.key]))));
  const show = (m: Macros, key: (typeof ROWS)[number]["key"]) => Math.round(m[key]);

  return (
    <div className="space-y-3 py-1" data-testid="swap-preview">
      <p className="text-sm font-semibold">{templateName}</p>

      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
            <th className="text-left font-semibold py-1" />
            <th className="text-right font-semibold py-1">Agora</th>
            {after.map((_, k) => (
              <th key={k} className="text-right font-semibold py-1">{several ? `Nova · Op ${k + 1}` : "Nova"}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.key} className="border-t border-border/40" data-testid={`swap-row-${r.key}`}>
              <td className="py-1">{r.label}</td>
              <td className="py-1 text-right">{show(before, r.key)}</td>
              {after.map((m, k) => (
                <td
                  key={k}
                  className={`py-1 text-right font-bold ${hasTarget && isFar(m[r.key], before[r.key], r.tolerance(before[r.key])) ? "text-amber-600" : ""}`}
                >
                  {show(m, r.key)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {!adjusted && (
        <Notice>
          {hasTarget
            ? "Não deu para ajustar as quantidades: a refeição salva não tem alimento calculável. Ela entra como foi salva."
            : "A refeição atual ainda não tem macros calculados, então a salva entra com as quantidades dela."}
        </Notice>
      )}
      {adjusted && misses && (
        <Notice>
          Só mudando as quantidades não fecha igual: os alimentos desta refeição salva não permitem.
          Os números em laranja são os que ficaram diferentes.
        </Notice>
      )}
      {currentUncounted > 0 && (
        <Notice>
          {currentUncounted === 1 ? "1 alimento da refeição atual não é calculado" : `${currentUncounted} alimentos da refeição atual não são calculados`} e
          {currentUncounted === 1 ? " ficou" : " ficaram"} fora da comparação.
        </Notice>
      )}
      {staleSwaps.length > 0 && (
        <Notice>Confira a troca “{staleSwaps.join("”, “")}”: a quantidade dela não foi ajustada.</Notice>
      )}

      {(changes.length > 0 || kept.length > 0) && (
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground mb-1">Quantidades</p>
          <ul className="space-y-1" data-testid="swap-quantities">
            {changes.map((c, i) => (
              <li key={`c${i}`} className="flex justify-between gap-3 text-xs">
                <span className="min-w-0">{c.name}{several && <span className="text-muted-foreground"> · Op {c.option + 1}</span>}</span>
                <span className="shrink-0 tabular-nums">
                  {c.from !== c.to && <span className="text-muted-foreground">{c.from} → </span>}
                  <b>{c.to}</b>
                </span>
              </li>
            ))}
            {kept.map((k, i) => (
              <li key={`k${i}`} className="flex justify-between gap-3 text-xs">
                <span className="min-w-0">
                  {k.name}{several && <span className="text-muted-foreground"> · Op {k.option + 1}</span>}
                  <span className="block text-[11px] text-muted-foreground">{KEPT_REASON[k.reason]}</span>
                </span>
                <span className="shrink-0 tabular-nums">{k.weight || "—"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {String(meal.notes ?? "").trim() && (
        <p className="text-[11px] text-muted-foreground">
          <b>Observação da refeição que o aluno vai ver:</b> {meal.notes}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" className="h-9" onClick={onBack}>
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Voltar
        </Button>
        <Button type="button" className="h-9 flex-1" onClick={onConfirm} data-testid="swap-confirm">
          Trocar refeição
        </Button>
      </div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-amber-600">
      <AlertCircle className="w-3 h-3 mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}
