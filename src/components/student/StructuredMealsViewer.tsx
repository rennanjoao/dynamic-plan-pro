/**
 * StructuredMealsViewer.tsx
 *
 * MUDANÇAS DESTA VERSÃO:
 * - carbMode e isCooked agora vivem aqui (estado global), não nos MealCards
 * - StickyDietBar centraliza os dois controles numa barra sticky no topo
 * - MealCard não tem mais useState para isCooked nem o toggle local de cru/cozido
 * - NutritionStrategyHeader recalcula iterativamente macros REAIS da dieta considerando
 * se a refeição participa do ciclo e dimensionando resíduos (proteína/gordura) da fonte de carbo.
 */

import { supplementUsageLine } from "@/lib/supplementPurchase";
import { createContext, useContext, useEffect, useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Clock, Flame, Dna, Wheat, Droplets, Salad, Check } from "lucide-react";
import { type CarbMode } from "@/components/student/CarbCycleSelector";
import StickyDietBar from "@/components/student/StickyDietBar";
import { calcItemMacros } from "@/lib/macroCalc";
import { hasHouseholdWord, householdApprox } from "@/lib/householdMeasures";

// "Mostrar medidas caseiras ao aluno" (protocolo deste aluno → setup.showHouseholdMeasures).
const HouseholdCtx = createContext(false);
import { cookInfo, displayFoodName } from "@/lib/cooking";
import { buildWeekStrip, CARB_LABEL, CARB_COLOR, todayKey, tomorrowKey } from "@/lib/weekCycle";
import {
  availableDayAction, readCookedPref, readDayOverride, resolveDayPlan, writeCookedPref, writeDayOverride,
  type DayOverride,
} from "@/lib/dietDayMode";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useMealCheckins } from "@/hooks/useMealCheckins";
import { slug } from "@/lib/slug";
import { localDateKey } from "@/lib/dateOnly";
import { useStudentBusyWeek } from "@/hooks/useBusyWeek";
import { isBusyKey } from "@/lib/busyWeek";

/** "SC_A" (Semana Corrida) aparece como "A"; o resto fica igual. */
const shortWorkoutKey = (k: string) => (isBusyKey(k) ? k.slice(3) : k);

// ─── Math engine ──────────────────────────────────────────────────────────────
/** Retorna saudação de acordo com o horário local do dispositivo */
function getGreeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

/** Parse seguro de hora no formato HH:MM. Retorna minutos desde 00:00 ou null. */
function parseTimeMinutes(time: unknown): number | null {
  if (typeof time !== "string") return null;
  const trimmed = time.trim();
  const match = trimmed.match(/^([0-9]{1,2}):([0-9]{2})$/);
  if (!match) return null;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Decide qual refeição deve vir aberta com base no horário local.
 * Regras:
 * - Só confia em meal.time quando estiver no padrão HH:MM.
 * - Não reordena o array: retorna o índice posicional do array original.
 * - Preferência: a refeição futura mais próxima da hora atual. Se todas já
 *   passaram, a última do dia. Se nenhum horário for válido, volta para 0.
 */
function getCurrentMealIndex(meals: any[]): number {
  if (!meals.length) return 0;
  const currentMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  let bestIndex = 0;
  let bestFutureDiff: number | null = null;
  let bestPastDiff: number | null = null;
  let bestPastIndex = 0;
  let hasAnyValidTime = false;

  meals.forEach((meal, index) => {
    const mealMinutes = parseTimeMinutes(meal?.time);
    if (mealMinutes === null) return;
    hasAnyValidTime = true;

    if (mealMinutes >= currentMinutes) {
      const diff = mealMinutes - currentMinutes;
      if (bestFutureDiff === null || diff < bestFutureDiff) {
        bestFutureDiff = diff;
        bestIndex = index;
      }
    } else {
      const diff = currentMinutes - mealMinutes;
      if (bestPastDiff === null || diff < bestPastDiff) {
        bestPastDiff = diff;
        bestPastIndex = index;
      }
    }
  });

  if (!hasAnyValidTime) return 0;
  return bestFutureDiff !== null ? bestIndex : bestPastIndex;
}


/**
 * Fator cozido ÷ cru do alimento. Fonte única: src/lib/cooking.ts
 * (catálogo → fallback por família; item já cozido sempre devolve 1).
 */
export function getCookedMultiplier(name: string): number {
  return cookInfo(name).factor;
}

export function applySmartMath(
  text: string,
  mode: CarbMode,
  isCooked: boolean,
  isCarbGroup: boolean,
  foodName = "",
  highPct = 15,
  lowPct = 15,
): string {
  if (!text) return "";
  const carbMult =
    mode === "high"
      ? 1 + highPct / 100
      : mode === "low" || mode === "off"
      ? 1 - lowPct / 100
      : 1;
  const cookedMult = isCooked ? getCookedMultiplier(foodName || text) : 1;
  const out = text.replace(
    /(\d+(?:[.,]\d+)?)(\s*)(g|ml|kg)/gi,
    (_, num, sp, unit) => {
      let v = Number(String(num).replace(",", "."));
      if (isCarbGroup) v *= carbMult;
      v *= cookedMult;
      return `${Math.round(v)}${sp}${unit}`;
    },
  );
  return out;
}

function stripHtml(str: string): string {
  return (str || "")
    .replace(/<[^>]*>/g, "")
    .replace(/class\s*=\s*["'][^"']*["']/gi, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
/** O alimento muda de peso ao passar de cru para cozido? (fator ≠ 1 e prescrito cru) */
function isConvertible(item: any): boolean {
  const n = stripHtml(item?.baseName || item?.name || "");
  if (!n) return false;
  const info = cookInfo(n);
  return info.state === "raw" && info.factor !== 1;
}

/** A refeição tem pelo menos um item (ou substituição) cujo peso muda no modo Cozido? */
function mealHasCookable(meal: any): boolean {
  const opts: any[] = Array.isArray(meal?.options) ? meal.options : [];
  return opts.some(
    (o: any) =>
      Array.isArray(o?.items) &&
      o.items.some((it: any) => isConvertible(it) || isConvertible(it?.substitution)),
  );
}

function calculateRealTotals(
  meals: any[],
  carbMode: CarbMode,
  highPct: number,
  lowPct: number
) {
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;

  meals.forEach((meal) => {
    // Isola as refeições que não participam do ciclo
    const effectiveMode = meal.carbCycle === false ? "base" : carbMode;
    const carbMult =
      effectiveMode === "high"
        ? 1 + highPct / 100
        : effectiveMode === "low" || effectiveMode === "off"
        ? 1 - lowPct / 100
        : 1;

    const opts: any[] = Array.isArray(meal.options) ? meal.options : [];
    const seenKind: Record<string, boolean> = {};

    opts.forEach((opt) => {
      const kind = opt?.kind || "other";
      // Soma apenas a Opção Principal (Opção 1) no placar
      if (seenKind[kind]) return;
      seenKind[kind] = true;

      const isCarbGroup = kind === "carb";
      const items: any[] = Array.isArray(opt?.items) ? opt.items : [];

      items.forEach((it) => {
        const m = calcItemMacros(it);
        // Aplica o ciclo apenas no grupo carboidrato.
        // Como fisicamente aumenta a porção da aveia/arroz, escala C, P e F do item.
        const mult = isCarbGroup ? carbMult : 1;

        totalP += m.protein * mult;
        totalC += m.carbs * mult;
        totalF += m.fat * mult;
      });
    });
  });

  return {
    protein: Math.round(totalP),
    carbs: Math.round(totalC),
    fat: Math.round(totalF),
  };
}

// ─── Constants ────────────────────────────────────────────────────────────────
const KIND_META = {
  carb:    { label: "CARBOIDRATO",       color: "text-amber-400",   border: "border-amber-500/20",   bg: "bg-amber-500/5"   },
  protein: { label: "PROTEÍNA",          color: "text-blue-400",    border: "border-blue-500/20",    bg: "bg-blue-500/5"    },
  fat:     { label: "GORDURA",           color: "text-rose-400",    border: "border-rose-500/20",    bg: "bg-rose-500/5"    },
  veg:     { label: "LEGUMES E SALADAS", color: "text-emerald-400", border: "border-emerald-500/20", bg: "bg-emerald-500/5" },
} as const;

type Kind = keyof typeof KIND_META;

const OPTION_LABELS = ["OPÇÃO PRINCIPAL", "OPÇÃO ALTERNATIVA", "OPÇÃO 3", "OPÇÃO 4", "OPÇÃO 5"];

// ─── NutritionStrategyHeader — macros recalculados de forma exata ─────────────
function NutritionStrategyHeader({
  payload,
  carbMode,
  highPct,
  lowPct,
  meals: mealsProp,
}: {
  payload: any;
  carbMode: CarbMode;
  highPct: number;
  lowPct: number;
  /** Refeições consideradas no cálculo (já filtradas por tipo de dia). */
  meals?: any[];
}) {
  const meals: any[] = Array.isArray(mealsProp)
    ? mealsProp
    : Array.isArray(payload?.meals) ? payload.meals : [];

  // Usa os macros REAIS dos alimentos quando disponíveis; caso contrário,
  // cai para os macros-meta definidos pelo coach (payload.macros).
  const realTotals = calculateRealTotals(meals, carbMode, highPct, lowPct);
  const hasRealData = realTotals.protein > 0 || realTotals.carbs > 0 || realTotals.fat > 0;

  const m = payload?.macros ?? {};
  const carbMult =
    carbMode === "high"
      ? 1 + highPct / 100
      : carbMode === "low" || carbMode === "off"
      ? 1 - lowPct / 100
      : 1;

  const baseCarbs   = Number(m.carbs   ?? 0);
  const baseFat     = Number(m.fat     ?? 0);
  const baseProtein = Number(m.protein ?? 0);
  const adjCarbs    = Math.round(baseCarbs * carbMult);

  // Prioriza totais reais dos alimentos TACO/industriais;
  // usa metas do coach como fallback quando não há dados TACO.
  const dispProtein = hasRealData ? realTotals.protein : baseProtein;
  const dispCarbs   = hasRealData ? realTotals.carbs   : adjCarbs;
  const dispFat     = hasRealData ? realTotals.fat     : baseFat;

  const adjCalories = dispProtein > 0 || dispCarbs > 0 || dispFat > 0
    ? Math.round(dispProtein * 4 + dispCarbs * 4 + dispFat * 9)
    : 0;

  const macros = [
    { icon: Flame,    value: adjCalories || "—", unit: "kcal", label: "Energia"  },
    { icon: Dna,      value: dispProtein || "—", unit: "g",   label: "Proteína" },
    { icon: Wheat,    value: dispCarbs   || "—", unit: "g",   label: "Carbo"    },
    { icon: Droplets, value: dispFat     || "—", unit: "g",   label: "Gordura"  },
  ];

  const modeLabel = carbMode === "high" ? "↑ Carboidrato Alto"
    : carbMode === "low" || carbMode === "off" ? "↓ Carboidrato Baixo"
    : null;

  return (
    <div className="glass-strong rounded-2xl overflow-hidden glow-primary mb-4">
      <div className="gradient-primary-soft px-5 py-3 border-b border-white/5 flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary/70 font-bold">
          Estratégia Nutricional
        </p>
        {modeLabel && (
          <span className="text-[11px] font-bold text-amber-400">{modeLabel}</span>
        )}
      </div>
      <div className="grid grid-cols-4 divide-x divide-white/5">
        {macros.map(({ icon: Icon, value, unit, label }) => (
          <div key={label} className="flex flex-col items-center py-4 px-2 min-w-0">
            <Icon className="w-3.5 h-3.5 text-primary/60 mb-1.5" />
            <span className="text-xl font-black text-foreground leading-none">{value}</span>
            <span className="text-[11px] text-primary font-bold mt-0.5">{unit}</span>
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function humanizeUnit(weight: string): string {
  if (!weight) return "";
  return weight
    .replace(/\b(uni|un)\b/gi, "unidade(s)")
    .replace(/\bml\b/gi, "ml (mililitros)")
    .replace(/\bmg\b/gi, "mg (miligramas)")
    .replace(/\bkg\b/gi, "kg (quilogramas)")
    .replace(/\bg\b/gi, "g (gramas)");
}

// ─── MacroSection ─────────────────────────────────────────────────────────────
/**
 * Medida caseira aproximada para o peso JÁ exibido ("270g" no modo cozido etc.). Só para gramas
 * puros; usa o alimento no estado mostrado (cozido no modo Cozido) — medida de cru não serve
 * para peso cozido.
 */
function householdFor(weightText: string, rawName: string, isCooked: boolean): string | null {
  const w = String(weightText || "").trim();
  if (!w || hasHouseholdWord(w)) return null;
  const m = /^(\d+(?:[.,]\d+)?)\s*g$/i.exec(w);
  if (!m) return null;
  const grams = parseFloat(m[1].replace(",", "."));
  const shown = displayFoodName(rawName, isCooked);
  if (isCooked && shown === rawName && cookInfo(rawName).state === "raw" && cookInfo(rawName).factor !== 1) return null;
  return householdApprox(shown, grams);
}

function MacroSection({
  kind, opts, mode, isCooked, highPct, lowPct, mealName,
}: {
  kind: Kind; opts: any[]; mode: CarbMode; isCooked: boolean; highPct: number; lowPct: number; mealName: string;
}) {
  const showHousehold = useContext(HouseholdCtx);
  const cfg = KIND_META[kind];
  const isCarb = kind === "carb";
  const [showAlternatives, setShowAlternatives] = useState(false);

  const filledOpts = opts.filter(
    (o: any) =>
      Array.isArray(o.items) &&
      o.items.some((it: any) => stripHtml(it?.baseName || it?.name || "")),
  );
  if (!filledOpts.length) return null;

  const hasAlternatives = filledOpts.length > 1;
  // A macro no topo da tela sempre soma a primeira opção — então é ela que
  // fica em destaque por padrão. As demais são substituições, não itens
  // extras: ficam escondidas atrás de um toque explícito, em vez de
  // empilhadas junto da opção principal.
  const visibleOpts = showAlternatives ? filledOpts : filledOpts.slice(0, 1);

  const renderItems = (opt: any) => {
    const items = (opt.items as any[])
      .map((it: any) => {
        const name = stripHtml(it?.baseName || it?.name || "");
        if (!name) return null;
        // CORREÇÃO: prioriza o weight textual do coach (preserva 'unidades', 'fatias', etc.).
        // rawWeight (gramas internas TACO) é usado apenas quando weight está vazio ou é só número.
        // CADA item (principal e substituição) converte com o PRÓPRIO fator — antes a
        // substituição herdava o fator do item principal (ex.: batata doce × 2,7 do arroz).
        const resolveWeight = (src: any, srcName: string) => {
          const weightStr = stripHtml(src?.weight || "");
          const hasUnitWord = /un|unid|fatia|ovo|colher|copo|porc/i.test(weightStr);
          const rawText = hasUnitWord
            ? weightStr
            : (src?.rawWeight ? `${src.rawWeight}g` : weightStr);
          return rawText
            ? applySmartMath(rawText, mode, isCooked, isCarb, srcName, highPct, lowPct)
            : "";
        };
        const sub = it?.substitution;
        const subName = stripHtml(sub?.baseName || sub?.name || "");
        const weight = resolveWeight(it, name);
        const subWeight = subName ? resolveWeight(sub, subName) : "";
        return {
          // No modo Cozido o nome acompanha o peso: "(cru)" → "(cozido)".
          name: displayFoodName(name, isCooked),
          weight,
          household: showHousehold ? householdFor(weight, name, isCooked) : null,
          sub: subName
            ? { name: displayFoodName(subName, isCooked), weight: subWeight, household: showHousehold ? householdFor(subWeight, subName, isCooked) : null }
            : null,
        };
      })
      .filter(Boolean) as { name: string; weight: string; household: string | null; sub: { name: string; weight: string; household: string | null } | null }[];
    return items;
  };


  return (
    <div className={`rounded-xl border ${cfg.border} ${cfg.bg} p-3`}>
      <p className={`text-[11px] uppercase tracking-[0.18em] font-black mb-3 ${cfg.color} flex items-center gap-1.5`}>
        {kind === "veg" && <Salad className="w-3 h-3" />}
        {cfg.label}
      </p>

      <div className="space-y-3">
        {visibleOpts.map((opt: any, i: number) => {
          const optIdx = filledOpts.indexOf(opt);
          const items = renderItems(opt);
          if (!items.length) return null;

          const optTitle = String(opt?.title || `Opção ${optIdx + 1}`);
          const anchorBase = `meal-${slug(mealName)}-${kind}-${slug(optTitle)}`;
          return (
            <div key={optIdx} className={i > 0 ? "pt-3 border-t border-white/5" : ""}>
              {hasAlternatives && (
                <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-bold mb-1.5">
                  {OPTION_LABELS[optIdx] ?? `OPÇÃO ${optIdx + 1}`}
                </p>
              )}
              <ul className="space-y-1">
                {items.map((item, ii) => (
                  <li key={ii} id={`${anchorBase}-item-${slug(item.name)}`}>
                    <div className="flex items-baseline justify-between gap-3 px-1">
                      <span className="text-sm leading-snug text-foreground/90 break-words min-w-0 flex-1">
                        {item.name}
                      </span>
                      {item.weight && (
                        <span className={`text-xs tabular-nums shrink-0 font-bold ${cfg.color} text-right`}>
                          {humanizeUnit(item.weight)}
                          {item.household && (
                            <span className="block text-[10px] font-medium text-muted-foreground" data-testid="household-approx">{item.household}</span>
                          )}
                        </span>
                      )}
                    </div>
                    {item.sub && (
                      <div className="mt-1 ml-4 pl-2.5 border-l-2 border-dashed border-amber-500/40 flex items-baseline justify-between gap-3">
                        <span className="text-[11px] leading-snug text-muted-foreground break-words min-w-0 flex-1">
                          <span className="text-amber-500 font-bold">↳ 🔁 Substituição opcional: </span>
                          {item.sub.name}
                        </span>
                        {item.sub.weight && (
                          <span className="text-[11px] tabular-nums shrink-0 font-bold text-amber-500 text-right">
                            {humanizeUnit(item.sub.weight)}
                            {item.sub.household && (
                              <span className="block text-[10px] font-medium text-muted-foreground">{item.sub.household}</span>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {opt.notes?.trim() && (
                <p className="text-[11px] text-muted-foreground italic mt-1.5 pl-1">
                  {stripHtml(opt.notes)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {hasAlternatives && (
        <button
          type="button"
          onClick={() => setShowAlternatives((v) => !v)}
          className={`mt-3 text-[11px] font-bold ${cfg.color} opacity-80 hover:opacity-100 transition-opacity`}
        >
          {showAlternatives
            ? "Ocultar outras opções"
            : `Trocar por outra opção (${filledOpts.length - 1})`}
        </button>
      )}
    </div>
  );
}

// ─── MealCard — sem estado local de isCooked, recebe via props ────────────────
const MEAL_ICONS = ["☀️", "🥗", "💪", "🍽️", "🌙", "⚡", "🥤", "🌿"];

function MealCard({
  meal, index, mode, isCooked, highPct, lowPct, supplements, isChecked, onToggleChecked, isCurrent,
  hasPair, isRestDay, onToggleRestDay,
}: {
  meal: any;
  index: number;
  mode: CarbMode;
  isCooked: boolean;
  highPct: number;
  lowPct: number;
  supplements?: any[];
  isChecked?: boolean;
  onToggleChecked?: (index: number) => void;
  isCurrent?: boolean;
  /** Esta refeição tem uma versão "irmã" (treino ↔ descanso) em outro item do array. */
  hasPair?: boolean;
  isRestDay?: boolean;
  onToggleRestDay?: () => void;
}) {
  const [open, setOpen] = useState(isCurrent ?? index === 0);


  const allOptions: any[] = Array.isArray(meal.options) ? meal.options : [];
  const hiddenKinds: string[] = Array.isArray(meal.hiddenKinds) ? meal.hiddenKinds : [];
  const isHidden = (k: string) => hiddenKinds.includes(k);
  const mealName = meal.name || `Refeição ${index + 1}`;
  const linkedSupps = (supplements || []).filter(
    (s: any) => s?.mealRef && s.mealRef === mealName,
  );

  const carbOpts    = allOptions.filter((o: any) => o?.kind === "carb");
  const proteinOpts = allOptions.filter((o: any) => o?.kind === "protein");
  const fatOpts     = allOptions.filter((o: any) => o?.kind === "fat");
  const vegOpts     = allOptions.filter(
    (o: any) => o?.kind === "veg" || o?.kind === "vegetable" || o?.kind === "salad",
  );

  // Se a refeição individual não participa do ciclo de carbo, força "base"
  const effectiveMode: CarbMode = meal.carbCycle === false ? "base" : mode;
  const icon = MEAL_ICONS[index % MEAL_ICONS.length];

  return (
    <div className="glass rounded-2xl overflow-hidden card-hover border border-white/[0.06]">
      <div className="flex items-center gap-2 px-4 sm:px-5 py-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-3 flex-1 min-w-0 text-left"
        >
          {onToggleChecked && (
            <motion.span
              role="checkbox"
              aria-checked={!!isChecked}
              aria-label={isChecked ? "Marcar como não feita" : "Marcar refeição como feita"}
              onClick={(e) => { e.stopPropagation(); onToggleChecked(index); }}
              whileTap={{ scale: 0.85 }}
              animate={isChecked ? { scale: [1, 1.2, 1] } : { scale: 1 }}
              transition={{ duration: 0.25 }}
              // Área de toque de 44px (mínimo para o dedo); o círculo visível continua com 28px.
              className="w-11 h-11 -m-2 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <span className={cn(
                "w-7 h-7 rounded-full border-2 flex items-center justify-center transition-colors",
                isChecked
                  ? "bg-emerald-500 border-emerald-500 text-black"
                  : "border-white/20 text-white/40 hover:border-emerald-500/60",
              )}>
                {isChecked ? <Check className="w-4 h-4" strokeWidth={3} /> : null}
              </span>
            </motion.span>
          )}
          <span className="text-xl leading-none shrink-0">{icon}</span>
          <span className="min-w-0">
            <span className="block font-bold text-foreground text-sm leading-tight truncate">
              {meal.name || `Refeição ${index + 1}`}
            </span>
            {meal.time && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3" />
                {meal.time}
              </span>
            )}
          </span>
        </button>
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {hasPair && onToggleRestDay && (
            <button
              type="button"
              onClick={onToggleRestDay}
              aria-label={isRestDay ? "Ver versão de treino" : "Ver versão sem treino"}
              className="text-[11px] font-bold px-2 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors whitespace-nowrap"
            >
              {isRestDay ? (
                <>
                  <span className="hidden sm:inline">← Ver versão de treino</span>
                  <span className="sm:hidden">← Treino</span>
                </>
              ) : (
                <>
                  <span className="hidden sm:inline">Ver versão sem treino →</span>
                  <span className="sm:hidden">Sem treino →</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Recolher refeição" : "Expandir refeição"}
            className="p-1 text-muted-foreground transition-transform duration-200 shrink-0"
          >
            <span className={cn("block text-xs", open && "rotate-180")}>▾</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="px-4 pb-4 space-y-2.5 border-t border-white/5 pt-3">
          {!isHidden("carb") && (
            <MacroSection kind="carb" opts={carbOpts} mode={effectiveMode} isCooked={isCooked} highPct={highPct} lowPct={lowPct} mealName={mealName} />
          )}
          {!isHidden("protein") && (
            <MacroSection kind="protein" opts={proteinOpts} mode={effectiveMode} isCooked={isCooked} highPct={highPct} lowPct={lowPct} mealName={mealName} />
          )}
          {!isHidden("fat") && (
            <MacroSection kind="fat" opts={fatOpts} mode={effectiveMode} isCooked={isCooked} highPct={highPct} lowPct={lowPct} mealName={mealName} />
          )}
          <MacroSection kind="veg" opts={vegOpts} mode={effectiveMode} isCooked={isCooked} highPct={highPct} lowPct={lowPct} mealName={mealName} />

          {linkedSupps.length > 0 && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5 space-y-1">
              <p className="text-[11px] uppercase tracking-wider font-bold text-primary">
                Suplementos desta refeição
              </p>
              {linkedSupps.map((s: any, i: number) => (
                <p key={i} className="text-xs text-foreground/90">
                  <span className="font-semibold">{s.studentAlias?.trim() || s.name}</span>
                  {(supplementUsageLine(s) || s.dose) ? ` · ${supplementUsageLine(s) || s.dose}` : ""}
                  {s.notes ? (
                    <span className="text-muted-foreground"> — {s.notes}</span>
                  ) : null}
                </p>
              ))}
            </div>
          )}

          {meal.notes && (
            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
              <p className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground mb-1">
                Observação
              </p>
              <p className="text-xs text-foreground/90 break-words whitespace-pre-wrap">
                {stripHtml(meal.notes)}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** 3 → "3 litros"; 2.5 → "2,5 litros". */
function formatLiters(v: number): string {
  const n = Math.round(v * 10) / 10;
  return `${String(n).replace(".", ",")} ${n === 1 ? "litro" : "litros"}`;
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function StructuredMealsViewer({ payload, studentName }: { payload: any; studentName?: string }) {
  const safeData = payload || {};
  const meals: any[] = Array.isArray(safeData.meals) ? safeData.meals : [];

  // Sessão do aluno para gravar meal_checkins do dia.
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUid(data.session?.user?.id ?? null));
  }, []);
  const dayKey = localDateKey();
  const { checked, toggle } = useMealCheckins(uid, dayKey, meals.length);

  // ── Contexto do dia ─────────────────────────────────────────────────────
  // Semana Corrida ligada: a semana (dias de treino/descanso + carbo) e os
  // treinos vêm do plano dela — o resto funciona igual à rotina normal,
  // inclusive "Hoje não vou treinar / Hoje vou treinar".
  const { data: busyData } = useStudentBusyWeek(uid);
  const busyPlan = busyData?.active && busyData.assignment ? busyData.assignment.payload : null;
  const weekSource = busyPlan
    ? { ...safeData, workouts: busyPlan.workouts, weekDays: busyPlan.weekDays, carbCycle: busyPlan.carbCycle }
    : safeData;
  const strip = buildWeekStrip(weekSource);
  const todayInfo = strip.find((d) => d.isToday)!;
  const tomorrowInfo = strip.find((d) => d.key === tomorrowKey())!;
  const workouts: any[] = Array.isArray(weekSource.workouts) ? weekSource.workouts : [];
  const findWorkout = (k: string) => workouts.find((w) => w.key === k);
  const todayWorkout = todayInfo.workoutKey ? findWorkout(todayInfo.workoutKey) : null;
  const tomorrowWorkout = tomorrowInfo.workoutKey ? findWorkout(tomorrowInfo.workoutKey) : null;

  // ── Estado dos controles da tela ───────────────────────────────────────
  const [carbMode, setCarbMode] = useState<CarbMode>(todayInfo.carb as CarbMode);
  const [isCooked, setIsCookedState] = useState(false);
  const [selectedDayTypeByPair, setSelectedDayTypeByPair] = useState<Record<string, "training" | "rest">>({});

  // ── "Hoje não vou treinar" / "Hoje vou treinar" (ver src/lib/dietDayMode.ts)
  // Só muda por ação explícita da aluna e só vale para hoje.
  const [dayOverride, setDayOverride] = useState<DayOverride | null>(null);

  const plannedTraining = !!todayWorkout;
  const hasCarbCycle =
    safeData?.setup?.carbCycle === true || safeData?.carbCycle === true;
  const computeDayPlan = (override: DayOverride | null) =>
    resolveDayPlan({ plannedTraining, plannedCarb: todayInfo.carb, override, hasCarbCycle });
  const dayPlan = computeDayPlan(dayOverride);
  // Ligou/desligou a Semana Corrida (ou o plano chegou depois): o carbo de hoje
  // acompanha a semana em uso, respeitando a escolha de hoje da aluna.
  const weekSourceKey = `${busyPlan ? "busy" : "main"}|${todayInfo.carb}|${todayInfo.workoutKey}`;
  useEffect(() => {
    setCarbMode(computeDayPlan(dayOverride).carb as CarbMode);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekSourceKey]);

  // Ao identificar a aluna: recupera a escolha de hoje e a preferência cru/cozido.
  useEffect(() => {
    if (!uid) return;
    const saved = readDayOverride(uid, dayKey);
    if (saved) {
      setDayOverride(saved);
      setCarbMode(computeDayPlan(saved).carb as CarbMode);
    }
    const cooked = readCookedPref(uid);
    if (cooked !== null) setIsCookedState(cooked);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, dayKey]);

  const setIsCooked = (v: boolean) => {
    setIsCookedState(v);
    if (uid) writeCookedPref(uid, v);
  };

  const applyDayOverride = (value: DayOverride | null) => {
    setDayOverride(value);
    if (uid) writeDayOverride(uid, dayKey, value);
    // Todas as refeições com par voltam a seguir o dia (descarta trocas manuais).
    setSelectedDayTypeByPair({});
    setCarbMode(computeDayPlan(value).carb as CarbMode);
  };

  // ── Refeições de Treino vs Descanso ────────────────────────────────────
  // CRÍTICO: nunca reindexar `meals`. O índice posicional original
  // (originalIndex) é a chave usada em meal_checkins.meal_index.
  const dayTypeOf = (meal: any): "all" | "training" | "rest" =>
    (meal?.day_type === "training" || meal?.day_type === "rest") ? meal.day_type : "all";
  const defaultDayType: "training" | "rest" = dayPlan.dayType;

  // Um pairId só é válido se existir de fato uma refeição parceira com o
  // mesmo pairId. Se a outra perna foi apagada no coach (ou perdida num
  // import de XLSX) sem limpar o pairId dela, a refeição fica "órfã": teria
  // pairId mas nenhuma parceira — o botão de alternar apareceria sem nada
  // pra alternar. Validamos aqui como rede de segurança.
  const validPairIds = useMemo(() => {
    const counts: Record<string, number> = {};
    meals.forEach((mm) => {
      const pid = typeof (mm as any)?.pairId === "string" ? (mm as any).pairId : "";
      if (pid) counts[pid] = (counts[pid] ?? 0) + 1;
    });
    return new Set(Object.keys(counts).filter((pid) => counts[pid] >= 2));
  }, [meals]);

  const visibleMeals = useMemo(
    () =>
      meals
        .map((meal, index) => ({ meal, originalIndex: index }))
        .filter(({ meal }) => {
          const dt = dayTypeOf(meal);
          if (dt === "all") return true;
          const rawPairId = typeof meal?.pairId === "string" ? meal.pairId : "";
          const pairId = rawPairId && validPairIds.has(rawPairId) ? rawPairId : "";
          const selectedType = pairId ? (selectedDayTypeByPair[pairId] ?? defaultDayType) : defaultDayType;
          return dt === selectedType;
        }),
    [meals, selectedDayTypeByPair, defaultDayType, validPairIds],
  );

  const waterLiters = Number(safeData?.macros?.water) || 0;

  const highPct: number = safeData.carbCycleHighPct ?? 15;
  const lowPct: number  = safeData.carbCycleLowPct  ?? 15;


  // Verifica se ALGUMA refeição tem alimento cozinhável (calcula uma vez)
  const hasCookable = useMemo(
    () => meals.some(mealHasCookable),
    [meals],
  );

  // ── Progresso de check-in — precisa refletir só o que está VISÍVEL agora ──
  // `checked` guarda status por índice ABSOLUTO (correto p/ persistência/Supabase),
  // mas a barra de progresso (StickyDietBar) deve somar só sobre visibleMeals —
  // senão o denominador conta a metade oculta do par treino/descanso e a barra
  // nunca fecha em 100%. Reindexamos aqui só para exibição; checked/toggle
  // continuam absolutos (não afeta a Vulnerabilidade 1).
  const visibleCheckinStats = useMemo(() => {
    const visibleChecked: Record<number, boolean> = {};
    visibleMeals.forEach(({ originalIndex }, pos) => {
      visibleChecked[pos] = !!checked[originalIndex];
    });
    const total = visibleMeals.length;
    const done = Object.values(visibleChecked).filter(Boolean).length;
    return {
      checked: visibleChecked,
      totalMeals: total,
      doneCount: done,
      progressPct: total ? Math.round((done / total) * 100) : 0,
    };
  }, [checked, visibleMeals]);

  // Índice da refeição que deve vir aberta por padrão (baseado no horário local).
  // NÃO reordena o array — mantém a referência posicional usada por meal_checkins.
  // Se a refeição "atual" por horário cair na metade OCULTA (ex.: treino,
  // mas o aluno está vendo a visão de descanso), recalcula só entre as
  // refeições realmente visíveis para não deixar nenhum card aberto por padrão.
  const currentMealIndex = useMemo(() => {
    const idx = getCurrentMealIndex(meals);
    if (visibleMeals.some((v) => v.originalIndex === idx)) return idx;
    const localIdx = getCurrentMealIndex(visibleMeals.map((v) => v.meal));
    return visibleMeals[localIdx]?.originalIndex ?? idx;
  }, [meals, visibleMeals]);

  const dayAction = availableDayAction({
    plannedTraining,
    plannedCarb: todayInfo.carb,
    hasPairs: validPairIds.size > 0,
    hasCarbCycle,
  });

  if (meals.length === 0) return null;


  // O card do dia mostra o carbo EFETIVO (muda quando a aluna marca "não vou treinar").
  const carbCfg = CARB_COLOR[dayPlan.carb];
  const carbCfgT = CARB_COLOR[tomorrowInfo.carb];

  return (
    <HouseholdCtx.Provider value={!!safeData?.setup?.showHouseholdMeasures}>
    <div className="w-full max-w-full overflow-x-clip">
      {/* ── Card de contexto do dia — saudação + carbo + treino ── */}
      <div className={cn(
        "rounded-2xl border p-4 mb-3 flex flex-col gap-2",
        carbCfg.border, carbCfg.bg
      )}>
        {/* Linha 1 — Saudação */}
        <p className="text-sm font-semibold text-foreground leading-tight">
          {getGreeting()}{studentName ? `, ${studentName}` : ""}! 👋
        </p>

        {/* Linha 2 — Tipo de carbo do dia */}
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className={cn("text-[11px] uppercase tracking-[0.2em] font-bold", carbCfg.text)}>
              Hoje · Carbo
            </p>
            <p className={cn("text-3xl font-black leading-none mt-0.5", carbCfg.text)}>
              {CARB_LABEL[dayPlan.carb]}
            </p>
          </div>
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {todayInfo.label}
          </span>
        </div>

        {/* Meta de água do coach (antes o coach preenchia e a aluna nunca via). */}
        {waterLiters > 0 && (
          <p className="text-[13px] text-foreground flex items-center gap-1.5" data-testid="water-target">
            <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
            Água hoje: <strong>{formatLiters(waterLiters)}</strong>
          </p>
        )}

        {/* Linha 3 — Treino ou mensagem de descanso */}
        {dayPlan.adjusted ? (
          <div className="rounded-xl bg-background/70 border border-border/60 px-3 py-2 flex items-center justify-between gap-2">
            <p className="text-[13px] text-foreground leading-snug">
              {dayOverride === "rest"
                ? <>Você marcou: <strong>hoje sem treino</strong>. Refeições na versão descanso{hasCarbCycle ? " e carbo Baixo" : ""}.</>
                : <>Você marcou: <strong>treino hoje</strong>. Refeições na versão treino.</>}
            </p>
            <button
              type="button"
              onClick={() => applyDayOverride(null)}
              className="shrink-0 text-[13px] font-semibold text-primary underline underline-offset-2 px-1 py-1"
            >
              Desfazer
            </button>
          </div>
        ) : todayWorkout ? (
          <p className="text-[12px] text-muted-foreground">
            Dia de treino{" "}
            <span className="text-foreground font-semibold">{shortWorkoutKey(todayWorkout.key)}</span>
            {todayWorkout.focus ? <> · {todayWorkout.focus}</> : null}
            {" "}— foco total na execução 💪
          </p>
        ) : (
          <p className="text-[12px] text-muted-foreground italic">
            Dia de descanso — recuperação é parte do processo. Hidrate-se bem e durma cedo 🌙
          </p>
        )}
        {!dayPlan.adjusted && dayAction && (
          <button
            type="button"
            onClick={() => applyDayOverride(dayAction === "skip" ? "rest" : "training")}
            className="self-start mt-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 px-3 py-1.5 text-[13px] font-semibold text-foreground active:scale-[0.98]"
          >
            {dayAction === "skip" ? "Hoje não vou treinar" : "Hoje vou treinar"}
          </button>
        )}
      </div>

      {/* ── Week strip (read-only) ── */}
      {busyPlan && (
        <p className="text-[11px] text-muted-foreground mb-1" data-testid="busy-diet-week">Semana Corrida: dias e carbo do seu plano secundário.</p>
      )}
      <div className="grid grid-cols-7 gap-1 mb-4">
        {strip.map((d) => {
          const cc = CARB_COLOR[d.carb];
          return (
            <div
              key={d.key}
              className={cn(
                "rounded-lg border bg-background/50 px-1 py-1 flex flex-col items-center gap-0.5",
                d.isToday ? "border-[#CC0000]" : "border-border/40"
              )}
            >
              <span className="text-[10px] uppercase text-muted-foreground tracking-wider">{d.abbr}</span>
              <span className="text-[12px] font-bold text-foreground leading-none">{d.workoutKey ? shortWorkoutKey(d.workoutKey) : "—"}</span>
              <span className={cn("text-[10px] font-bold uppercase px-1 py-px rounded border leading-none mt-0.5", cc.pill)}>
                {CARB_LABEL[d.carb]}
              </span>
            </div>
          );
        })}
      </div>



      <NutritionStrategyHeader
        payload={safeData}
        carbMode={carbMode}
        highPct={highPct}
        lowPct={lowPct}
        meals={visibleMeals.map((v) => v.meal)}
      />

      {/* Barra sticky com os dois controles */}
      <StickyDietBar
        carbMode={carbMode}
        onCarbChange={setCarbMode}
        isCooked={isCooked}
        onCookedChange={setIsCooked}
        hasCarbCycle={hasCarbCycle}
        hasCookable={hasCookable}
        totalMeals={visibleCheckinStats.totalMeals}
        doneCount={visibleCheckinStats.doneCount}
        progressPct={visibleCheckinStats.progressPct}
        checked={visibleCheckinStats.checked}
      />

      {/* Grid de refeições */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4">
        {visibleMeals.map(({ meal, originalIndex }) => (
          <MealCard
            key={originalIndex}
            meal={meal}
            index={originalIndex}
            mode={carbMode}
            isCooked={isCooked}
            highPct={highPct}
            lowPct={lowPct}
            supplements={safeData.supplements}
            isChecked={!!checked[originalIndex]}
            onToggleChecked={uid ? toggle : undefined}
            isCurrent={originalIndex === currentMealIndex}
            hasPair={!!meal?.pairId && validPairIds.has(meal.pairId)}
            isRestDay={dayTypeOf(meal) === "rest"}
            onToggleRestDay={(meal?.pairId && validPairIds.has(meal.pairId)) ? () => {
              const pairId = String(meal.pairId);
              const currentType = selectedDayTypeByPair[pairId] ?? defaultDayType;
              setSelectedDayTypeByPair((prev) => ({
                ...prev,
                [pairId]: currentType === "rest" ? "training" : "rest",
              }));
            } : undefined}
          />
        ))}
      </div>

      {/* ── Preview de amanhã ── */}
      <div className={cn(
        "mt-4 rounded-xl border px-4 py-3 flex flex-col gap-1",
        carbCfgT.border, carbCfgT.bg
      )}>
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground font-bold">
          Amanhã — prepare-se
        </p>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm text-foreground/90">
            {tomorrowWorkout ? (
              <>
                Treino{" "}
                <span className="font-bold">{shortWorkoutKey(tomorrowWorkout.key)}</span>
                {tomorrowWorkout.focus ? <> · {tomorrowWorkout.focus}</> : null}
              </>
            ) : (
              <span className="italic text-muted-foreground">Descanso</span>
            )}
          </p>
          <span className={cn(
            "text-[11px] font-bold uppercase tracking-wider px-2 py-1 rounded-full border shrink-0",
            carbCfgT.pill
          )}>
            Carbo {CARB_LABEL[tomorrowInfo.carb]}
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {tomorrowWorkout
            ? "Organize suas refeições com antecedência para garantir energia no treino."
            : "Aproveite para descansar e repor as energias para os próximos dias."}
        </p>
      </div>
    </div>
    </HouseholdCtx.Provider>
  );
}
