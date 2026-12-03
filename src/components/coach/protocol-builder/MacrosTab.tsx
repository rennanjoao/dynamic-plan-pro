import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CalendarDays, SplitSquareHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ProtocolPayload, WEEKDAYS } from "@/lib/protocolSchema";
import { normalizeCarb, CARB_LABEL, CARB_COLOR, type CarbLevel } from "@/lib/weekCycle";
import { trainingDaysFromWeek } from "@/lib/weekTraining";
import { calcDayMacros, scaleOptionForMacroDelta, type OptionKind } from "@/lib/macroCalc";
import type { StudentContext } from "@/lib/studentContext";
import { EnergyBaseCard } from "./EnergyBaseCard";

/**
 * MacrosTab — extraído de ProtocolBuilder.tsx sem mudança de comportamento.
 * Mantém exatamente a mesma lógica de auto-cálculo de calorias e ciclo de carbo.
 *
 * Resumo do ciclo (carbo/kcal por tipo de dia + média semanal): puramente
 * derivado de `payload` a cada render — muda sozinho junto com o %/tipo de
 * dia, sem precisar de estado ou efeito próprio.
 */
const CARB_LEVELS: CarbLevel[] = ["high", "base", "off"];

export function MacrosTab({
  payload, setPayload, onEditWeek, studentCtx,
}: {
  payload: ProtocolPayload;
  /** Dados do aluno (anamnese/check-in) para a base calórica. */
  studentCtx?: StudentContext | null;
  setPayload: (p: ProtocolPayload) => void;
  /** Leva até a faixa da semana (aba Treino): único lugar de editar treino e carbo por dia. */
  onEditWeek?: () => void;
}) {
  const m = payload.macros;
  const [distributeOpen, setDistributeOpen] = useState(false);

  // Compara a meta de macro (painel) com o que já está de fato montado nas
  // refeições (soma da Opção 1 de cada kind, igual ao cálculo do dia na aba
  // Dieta). A diferença é o que dá pra redistribuir pelas refeições sem
  // trocar alimento nenhum — só ajustando gramagem.
  const dayMacros = useMemo(
    () => calcDayMacros(payload.meals.filter((mm) => !(mm as any).excludeFromDayTotal)),
    [payload.meals],
  );

  // ── Refeições de Treino vs Descanso (independente do ciclo de carbo) ──
  // IMPORTANTE: aqui NÃO filtramos por excludeFromDayTotal. Esses totais já
  // são separados corretamente por day_type (treino vs. descanso), então não
  // sofrem o problema de contagem dupla que o excludeFromDayTotal resolve na
  // barra única "Macros do dia" (acima) — filtrar aqui de novo esconderia a
  // refeição legítima do card do dia a que ela pertence.
  const dayTypeOf = (meal: any): "all" | "training" | "rest" => (meal?.day_type ?? "all");
  const hasDayVariation = useMemo(
    () => payload.meals.some((mm) => dayTypeOf(mm) !== "all"),
    [payload.meals],
  );
  // Da semana do Treino (Pacote B da auditoria); o número salvo só vale
  // enquanto a semana não foi montada.
  const weekTrainingDays = trainingDaysFromWeek(payload.weekDays, payload.workouts);
  const trainingDays = weekTrainingDays ?? Math.min(7, Math.max(0, Number(payload.setup?.trainingDaysPerWeek ?? 5)));
  const kcalOf = (mac: { kcal: number }) => Math.round(mac.kcal);

  // excludeFromDayTotal serve a 2 cenários diferentes:
  //  1) refeição bônus/livre SEM pairId — nunca deve entrar em nenhum total.
  //  2) uma perna de um par treino/descanso (COM pairId), isolada só na
  //     barra única "Macros do dia" (acima) enquanto o coach monta a dieta.
  //     Aqui o day_type já separa treino de descanso corretamente, então
  //     essa flag não se aplica — do contrário o dia de descanso zeraria a
  //     média semanal até o coach religar a flag manualmente.
  // Só a flag "solta" (sem pairId) remove a refeição do cálculo por tipo de dia.
  const includeInDayTypeTotal = (mm: any) => !mm.excludeFromDayTotal || !!mm.pairId;

  const trainingTotals = useMemo(
    () => calcDayMacros(payload.meals.filter((mm) => dayTypeOf(mm) !== "rest" && includeInDayTypeTotal(mm))),
    [payload.meals],
  );
  const restTotals = useMemo(
    () => calcDayMacros(payload.meals.filter((mm) => dayTypeOf(mm) !== "training" && includeInDayTypeTotal(mm))),
    [payload.meals],
  );
  const weeklyAvgDayTypeKcal = Math.round(
    (kcalOf(trainingTotals) * trainingDays + kcalOf(restTotals) * (7 - trainingDays)) / 7,
  );

  const macroDeltas = {
    carbs: m.carbs - dayMacros.carbs,
    protein: m.protein - dayMacros.protein,
    fat: m.fat - dayMacros.fat,
  };
  const hasMacroDelta =
    Math.abs(macroDeltas.carbs) >= 1 || Math.abs(macroDeltas.protein) >= 1 || Math.abs(macroDeltas.fat) >= 1;
  const fiberDelta = Number(m.fiber ?? 25) - dayMacros.fiber;
  const upd = (k: keyof typeof m, v: number | string) => {
    const next = { ...m, [k]: v } as typeof m;
    // Recalcula calorias automaticamente ao alterar macros
    if (k === "protein" || k === "carbs" || k === "fat") {
      const p = k === "protein" ? Number(v) : next.protein;
      const c = k === "carbs"   ? Number(v) : next.carbs;
      const f = k === "fat"     ? Number(v) : next.fat;
      next.calories = Math.round(p * 4 + c * 4 + f * 9);
    }
    setPayload({ ...payload, macros: next });
  };

  const highPct = payload.carbCycleHighPct ?? 15;
  const lowPct = payload.carbCycleLowPct ?? 15;
  const carbForLevel = (lvl: CarbLevel) =>
    lvl === "high" ? m.carbs * (1 + highPct / 100) : lvl === "off" ? m.carbs * (1 - lowPct / 100) : m.carbs;
  const kcalForLevel = (lvl: CarbLevel) => Math.round(m.calories + (carbForLevel(lvl) - m.carbs) * 4);

  const dayCounts: Record<CarbLevel, number> = { high: 0, base: 0, off: 0 };
  WEEKDAYS.forEach((d) => { dayCounts[normalizeCarb(payload.carbCycle?.[d.key])]++; });

  const weeklyAvgKcal = Math.round(
    CARB_LEVELS.reduce((sum, lvl) => sum + dayCounts[lvl] * kcalForLevel(lvl), 0) / 7,
  );

  return (
    <Card className="bg-card/60 border-border p-4">
      <p className="text-xs text-muted-foreground mb-3">Base calórica e macros. Servem de referência para ciclo de carbo.</p>
      <div className="mb-3"><EnergyBaseCard ctx={studentCtx} payload={payload} setPayload={setPayload} /></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <div><Label className="text-xs">Calorias <span className="text-[11px] text-muted-foreground">(auto)</span></Label><Input type="number" value={m.calories} onChange={(e) => upd("calories", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div><Label className="text-xs">Proteína (g)</Label><Input type="number" value={m.protein} onChange={(e) => upd("protein", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div><Label className="text-xs">Carbo (g)</Label><Input type="number" value={m.carbs} onChange={(e) => upd("carbs", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div><Label className="text-xs">Gordura (g)</Label><Input type="number" value={m.fat} onChange={(e) => upd("fat", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div><Label className="text-xs">Fibras (g)</Label><Input type="number" min="0" value={m.fiber ?? 25} onChange={(e) => upd("fiber", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div><Label className="text-xs">Água (L)</Label><Input type="number" step="0.1" value={m.water} onChange={(e) => upd("water", Number(e.target.value) || 0)} className="mt-1 h-9 text-sm" /></div>
        <div>
          <Label className="text-xs">Objetivo</Label>
          <Select value={m.goal} onValueChange={(v) => upd("goal", v)}>
            <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="hipertrofia">Hipertrofia</SelectItem>
              <SelectItem value="emagrecimento">Emagrecimento</SelectItem>
              <SelectItem value="recomposicao">Recomposição</SelectItem>
              <SelectItem value="performance">Performance</SelectItem>
              <SelectItem value="manter">Manutenção</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {payload.meals.length > 0 && (
        <div className="border-t border-border/40 pt-3 mt-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <Label className="text-xs font-semibold">Meta vs. dieta montada</Label>
              <p className="text-[11px] text-muted-foreground mt-0.5">Comparado com a Opção 1 de cada refeição.</p>
              <div className="flex items-center gap-3 mt-1.5 text-[11px]">
                <MacroDeltaBadge label="Carbo" value={macroDeltas.carbs} />
                <MacroDeltaBadge label="Prot" value={macroDeltas.protein} />
                <MacroDeltaBadge label="Gord" value={macroDeltas.fat} />
                <MacroDeltaBadge label="Fibras" value={fiberDelta} approx={(dayMacros.fiberUnknown || 0) > 0} />
              </div>
              {(dayMacros.fiberUnknown || 0) > 0 && (
                <p className="text-[11px] text-amber-600 mt-1">
                  * Fibra incompleta: {dayMacros.fiberUnknown} {dayMacros.fiberUnknown === 1 ? "alimento sem dado de fibra" : "alimentos sem dado de fibra"} na base. O valor real tende a ser maior.
                </p>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={!hasMacroDelta}
              onClick={() => setDistributeOpen(true)}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5 mr-1.5" /> Distribuir diferença pelas refeições
            </Button>
          </div>
        </div>
      )}

      <DistributeMacroDialog
        open={distributeOpen}
        onOpenChange={setDistributeOpen}
        payload={payload}
        setPayload={setPayload}
        deltas={macroDeltas}
      />

      {/* ── Treino vs Descanso — só aparece quando há refeições marcadas ── */}
      <div className="border-t border-border/40 pt-3 mt-4">
        <div className="flex items-center justify-between gap-3 flex-wrap" data-testid="training-days">
          <div>
            <Label className="text-xs font-semibold">Dias de treino por semana</Label>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {weekTrainingDays != null
                ? "Contado da semana do Treino. Usado na média calórica semanal das refeições de treino/descanso."
                : "Monte a semana no Treino para contar automaticamente (até lá vale o número salvo)."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tabular-nums text-foreground" data-testid="training-days-value">{trainingDays}</span>
            {onEditWeek && (
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onEditWeek}>
                <CalendarDays className="w-3.5 h-3.5 mr-1.5" /> {weekTrainingDays != null ? "Ver semana" : "Montar semana"}
              </Button>
            )}
          </div>
        </div>

        {hasDayVariation && (
          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <DayTypeTotalsCard title="Dia de treino" totals={trainingTotals} accent="text-primary" borderClass="border-primary/30 bg-primary/5" />
              <DayTypeTotalsCard title="Dia de descanso" totals={restTotals} accent="text-sky-500" borderClass="border-sky-500/30 bg-sky-500/5" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/40 bg-card/60 px-3 py-1.5">
              <span className="text-[11px] text-muted-foreground">
                Média calórica semanal ({trainingDays} treino · {7 - trainingDays} descanso)
              </span>
              <span className="text-xs font-bold text-foreground">{weeklyAvgDayTypeKcal} kcal/dia</span>
            </div>
          </div>
        )}
      </div>



      <div className="border-t border-border/40 pt-3 mt-4">
        <div className="flex items-center justify-between mb-2">
          <Label className="text-xs font-semibold">Ciclo de Carboidratos</Label>
          <Switch checked={payload.setup.carbCycle} onCheckedChange={(v) => setPayload({ ...payload, setup: { ...payload.setup, carbCycle: v }, carbCycle: v ? Object.fromEntries(WEEKDAYS.map((d) => [d.key, "base"])) : {} })} />
        </div>
        {payload.setup.carbCycle && (
          <div className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-3 mt-2">
            <p className="text-[11px] text-muted-foreground">Variação percentual de carboidratos aplicada automaticamente nos dias de ciclo.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] uppercase tracking-wider text-emerald-500">Dia Alto — + %</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input type="number" min={1} max={100} value={payload.carbCycleHighPct ?? 15} onChange={(e) => setPayload({ ...payload, carbCycleHighPct: Number(e.target.value) || 15 })} className="h-8 text-xs w-20" />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">× {(1 + (payload.carbCycleHighPct ?? 15) / 100).toFixed(2)}</p>
              </div>
              <div>
                <Label className="text-[11px] uppercase tracking-wider text-amber-500">Dia Off/Baixo — − %</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input type="number" min={1} max={100} value={payload.carbCycleLowPct ?? 15} onChange={(e) => setPayload({ ...payload, carbCycleLowPct: Number(e.target.value) || 15 })} className="h-8 text-xs w-20" />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">× {(1 - (payload.carbCycleLowPct ?? 15) / 100).toFixed(2)}</p>
              </div>
            </div>

            {/* Resumo por tipo de dia — carbo(g) e kcal, mais quantos dias de cada,
                tudo recalculado a cada render a partir do payload atual. */}
            <div className="border-t border-border/40 pt-3">
              <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">Resumo por dia</Label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                {CARB_LEVELS.map((lvl) => (
                  <div key={lvl} className={`rounded-lg border p-2 ${CARB_COLOR[lvl].bg} ${CARB_COLOR[lvl].border}`}>
                    <p className={`text-[11px] font-bold uppercase tracking-wide ${CARB_COLOR[lvl].text}`}>{CARB_LABEL[lvl]}</p>
                    <p className="text-sm font-bold text-foreground mt-0.5 leading-tight">
                      {Math.round(carbForLevel(lvl))}<span className="text-[11px] font-normal text-muted-foreground">g carbo</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-tight">{kcalForLevel(lvl)} kcal</p>
                    <p className="text-[11px] text-muted-foreground mt-1">{dayCounts[lvl]} {dayCounts[lvl] === 1 ? "dia" : "dias"}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between mt-2 rounded-lg border border-border/40 bg-card/60 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">Média semanal (7 dias)</span>
                <span className="text-xs font-bold text-foreground">{weeklyAvgKcal} kcal/dia</span>
              </div>
            </div>

            {/* Tipo de cada dia: só leitura aqui — edita-se na faixa da semana do
                Treino (antes dava para mudar nos dois lugares). */}
            <div className="border-t border-border/40 pt-3" data-testid="carb-week-summary">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">Tipo de cada dia</Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {dayCounts.high} Alto · {dayCounts.base} Base · {dayCounts.off} Baixo — edite na semana do Treino
                  </p>
                </div>
                {onEditWeek && (
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onEditWeek} data-testid="edit-carb-week">
                    <CalendarDays className="w-3.5 h-3.5 mr-1.5" /> Editar na semana
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1 mt-2">
                {WEEKDAYS.map((d) => {
                  const cur = normalizeCarb(payload.carbCycle?.[d.key]);
                  return (
                    <div key={d.key} className={`rounded-md border px-0.5 py-1 text-center ${CARB_COLOR[cur].bg} ${CARB_COLOR[cur].border}`}>
                      <p className="text-[11px] uppercase text-muted-foreground">{d.label.slice(0, 3)}</p>
                      <p className={`text-[11px] font-bold ${CARB_COLOR[cur].text}`}>{CARB_LABEL[cur]}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function DayTypeTotalsCard({
  title, totals, accent, borderClass,
}: {
  title: string;
  totals: { kcal: number; protein: number; carbs: number; fat: number };
  accent: string;
  borderClass: string;
}) {
  return (
    <div className={`rounded-lg border p-2 ${borderClass}`}>
      <p className={`text-[11px] font-bold uppercase tracking-wide ${accent}`}>{title}</p>
      <p className="text-sm font-bold text-foreground mt-0.5 leading-tight">
        {Math.round(totals.kcal)}<span className="text-[11px] font-normal text-muted-foreground"> kcal</span>
      </p>
      <p className="text-[11px] text-muted-foreground leading-tight">
        P {Math.round(totals.protein)}g · C {Math.round(totals.carbs)}g · G {Math.round(totals.fat)}g
      </p>
    </div>
  );
}

function MacroDeltaBadge({ label, value, approx = false }: { label: string; value: number; approx?: boolean }) {
  const r = Math.round(value);
  const cls = Math.abs(r) < 1 ? "text-muted-foreground" : r > 0 ? "text-emerald-500" : "text-rose-500";
  return (
    <span title={approx ? "Valor aproximado: há alimentos sem dado de fibra na base" : undefined}>
      {label}: <b className={cls}>{r >= 0 ? "+" : ""}{r}g{approx ? "*" : ""}</b>
    </span>
  );
}

const KIND_MACRO_LABEL: Record<OptionKind, string> = {
  carb: "Carboidrato",
  protein: "Proteína",
  fat: "Gordura",
};
const KIND_MACRO_KEY: Record<OptionKind, "carbs" | "protein" | "fat"> = {
  carb: "carbs",
  protein: "protein",
  fat: "fat",
};

/**
 * Dialog "Distribuir diferença pelas refeições".
 *
 * Deixa o coach escolher qual macro redistribuir (dentre os que têm
 * diferença entre meta e dieta montada) e qual % da diferença vai pra cada
 * refeição. Ao aplicar, ajusta a gramagem dos alimentos já lançados na
 * Opção 1 (a que conta pro total do dia) de cada refeição selecionada,
 * preservando a proporção entre eles — sem trocar nenhum alimento.
 */
function DistributeMacroDialog({
  open, onOpenChange, payload, setPayload, deltas,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  deltas: Record<"carbs" | "protein" | "fat", number>;
}) {
  const kinds = (["carb", "protein", "fat"] as OptionKind[]).filter(
    (k) => Math.abs(deltas[KIND_MACRO_KEY[k]]) >= 1
  );
  const [kind, setKind] = useState<OptionKind>(kinds[0] || "carb");
  const [pcts, setPcts] = useState<Record<number, number>>({});

  useEffect(() => {
    if (!open) return;
    setPcts({});
    if (kinds.length && !kinds.includes(kind)) setKind(kinds[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const macroKey = KIND_MACRO_KEY[kind];
  const deltaTotal = deltas[macroKey] || 0;
  const sumPct = Object.values(pcts).reduce((a, b) => a + (Number(b) || 0), 0);

  function apply() {
    if (Math.abs(deltaTotal) < 1 || sumPct <= 0) { onOpenChange(false); return; }

    let anyApplied = false;
    let anySkipped = false;
    const meals = payload.meals.map((meal, mealIdx) => {
      const pct = Number(pcts[mealIdx]) || 0;
      if (pct <= 0) return meal;
      const mealDelta = (deltaTotal * pct) / 100;

      const all: any[] = Array.isArray((meal as any).options) ? (meal as any).options : [];
      let firstIdx = -1;
      for (let i = 0; i < all.length; i++) { if (all[i]?.kind === kind) { firstIdx = i; break; } }
      if (firstIdx === -1) { anySkipped = true; return meal; }

      const opt = all[firstIdx];
      const res = scaleOptionForMacroDelta(opt, macroKey, mealDelta);
      if (!res.ok) { anySkipped = true; return meal; }
      anyApplied = true;

      const newItems = (opt.items as any[]).map((it: any, i: number) => {
        const found = res.items.find((r) => r.index === i);
        if (!found || !found.resolved) return it;
        return { ...it, weight: `${found.grams}g`, rawWeight: found.grams };
      });
      const newAll = [...all];
      newAll[firstIdx] = { ...opt, items: newItems };
      return { ...meal, options: newAll } as typeof meal;
    });

    setPayload({ ...payload, meals });
    if (anyApplied) toast.success("Gramagens redistribuídas conforme os percentuais.");
    if (anySkipped) toast.warning("Alguma(s) refeição(ões) não puderam ser ajustadas automaticamente (sem alimento reconhecido na Opção 1).");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Distribuir diferença pelas refeições</DialogTitle>
          <DialogDescription className="text-xs">
            Ajusta a gramagem dos alimentos já lançados na Opção 1 de cada refeição escolhida, mantendo a proporção entre eles — sem trocar alimento.
          </DialogDescription>
        </DialogHeader>

        {kinds.length === 0 ? (
          <p className="text-xs text-muted-foreground italic py-6 text-center">A meta já bate com a dieta montada.</p>
        ) : (
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">Macro</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as OptionKind)}>
                <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {kinds.map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_MACRO_LABEL[k]} ({deltas[KIND_MACRO_KEY[k]] >= 0 ? "+" : ""}{Math.round(deltas[KIND_MACRO_KEY[k]])}g)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Diferença a distribuir:{" "}
                <span className={`font-bold ${deltaTotal >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                  {deltaTotal >= 0 ? "+" : ""}{Math.round(deltaTotal)}g
                </span>
              </p>
            </div>

            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
              {payload.meals.map((meal, i) => {
                // Refeições sem NENHUMA opção desse kind (nem oculta) não têm onde
                // aplicar o ajuste — desabilita aqui em vez de deixar digitar %
                // e só avisar depois de "Aplicar" que não deu.
                const hasKind = Array.isArray((meal as any).options)
                  && (meal as any).options.some((o: any) => o?.kind === kind);
                return (
                  <div key={i} className="flex items-center gap-2">
                    <span className={`text-xs flex-1 truncate ${!hasKind ? "text-muted-foreground/50" : ""}`}>
                      {(meal as any).name || `Refeição ${i + 1}`}
                    </span>
                    {hasKind ? (
                      <>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={pcts[i] ?? ""}
                          onChange={(e) => setPcts((p) => ({ ...p, [i]: Number(e.target.value) || 0 }))}
                          className="h-8 w-20 text-xs"
                          placeholder="0"
                        />
                        <span className="text-xs text-muted-foreground w-4">%</span>
                      </>
                    ) : (
                      <span className="text-[11px] text-muted-foreground/50 italic">sem {KIND_MACRO_LABEL[kind].toLowerCase()}</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className={`text-[11px] ${Math.round(sumPct) === 100 ? "text-emerald-500" : "text-amber-500"}`}>
              Total: {Math.round(sumPct)}%{Math.round(sumPct) !== 100 ? " — some 100% para usar toda a diferença" : ""}
            </div>

            <Button onClick={apply} disabled={sumPct <= 0} className="w-full">Aplicar distribuição</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default MacrosTab;
