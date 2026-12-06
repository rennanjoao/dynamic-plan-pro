import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { ChevronDown, Trash2, Plus, Sparkles, Pill, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ProtocolPayload, SUPPLEMENT_PURCHASE_TYPES } from "@/lib/protocolSchema";
import {
  PHARMACEUTICAL_FORMS, QUOTE_QUANTITY_PRESETS, SUPPLEMENT_GOAL_CHIPS,
  persistedPurchaseType, resolveSupplementKind, supplementGoals, supplementUsageLine,
  type SupplementKind,
} from "@/lib/supplementPurchase";
import { GuidelinesTemplateQuickPicker } from "@/components/coach/GuidelinesTemplateQuickPicker";
import { ModelsMenu } from "./ModelsMenu";
import { ExpandableTextarea } from "@/components/shared/ExpandableTextarea";
import { SupplementCopyDialog } from "./SupplementCopyDialog";
import { mergeSupplements, type StudentSupplements } from "@/lib/supplementCopy";

/**
 * GuidelinesTab + SupplementsSection — extraídos de ProtocolBuilder.tsx
 * sem qualquer mudança de comportamento. Mantidos juntos por acoplamento direto
 * (SupplementsSection é renderizado dentro do GuidelinesTab).
 */
export function GuidelinesTab({ payload, setPayload, coachId = null, studentId = null, onOpenTemplateLibrary }: { payload: ProtocolPayload; setPayload: (p: ProtocolPayload) => void; coachId?: string | null; studentId?: string | null; onOpenTemplateLibrary?: () => void }) {
  const upd = (k: keyof ProtocolPayload["guidelines"], v: string) => setPayload({ ...payload, guidelines: { ...payload.guidelines, [k]: v } });
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({
    training: false, diet: false, weekOrganization: false, supplementation: false,
  });
  const toggle = (k: string) => setOpenMap((m) => ({ ...m, [k]: !m[k] }));
  const blocks: Array<{ k: keyof ProtocolPayload["guidelines"]; label: string; emoji: string; hint?: string; minH: string }> = [
    { k: "training",         label: "Diretrizes de treino", emoji: "🏋️", hint: "Regras gerais (foco, intensidade, falha, descanso)", minH: "min-h-[100px]" },
    { k: "diet",             label: "Diretrizes da dieta",  emoji: "🍽️", hint: "Hidratação, sal, fibras, suplementos com refeições",  minH: "min-h-[100px]" },
    { k: "weekOrganization", label: "Organização da semana", emoji: "📅", hint: "Ex.: Seg/Qua/Sex carbo alto · Ter/Qui/Sab/Dom carbo baixo", minH: "min-h-[80px]" },
    { k: "supplementation",  label: "Sono", emoji: "🌙", hint: "Rotina, duração, qualidade e higiene do sono", minH: "min-h-[100px]" },
  ];
  return (
    <Card className="bg-card/60 border-border p-4 space-y-4">
      {/* Modelos: mesmo botão e mesmo canto das outras abas (Pacote B da auditoria). */}
      <div className="flex items-center justify-end gap-2">
        <ModelsMenu
          sections={[{ title: "Diretrizes", content: <GuidelinesTemplateQuickPicker payload={payload} setPayload={setPayload} coachId={coachId} /> }]}
          onOpenLibrary={onOpenTemplateLibrary}
        />
      </div>

      {blocks.map((b) => {
        const isOpen = openMap[b.k as string] ?? true;
        const val = (payload.guidelines[b.k] ?? "") as string;
        const preview = val.trim().slice(0, 80);
        return (
          <div key={b.k as string} className="border border-border/40 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => toggle(b.k as string)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-muted/30 hover:bg-muted/50 text-left"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold"><span className="mr-1">{b.emoji}</span>{b.label}</p>
                {!isOpen && preview && (
                  <p className="text-[11px] text-muted-foreground truncate">{preview}{val.length > 80 ? "…" : ""}</p>
                )}
                {!isOpen && !preview && (
                  <p className="text-[11px] text-muted-foreground italic">vazio</p>
                )}
              </div>
              <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform shrink-0", isOpen && "rotate-180")} />
            </button>
            {isOpen && (
              <div className="p-3 space-y-1">
                {b.hint && <p className="text-[11px] text-muted-foreground">{b.hint}</p>}
                <ExpandableTextarea
                  value={val}
                  onChange={(v) => upd(b.k, v)}
                  title={b.label}
                  maxHeight={480}
                  className={cn(b.minH, "text-sm")}
                />
              </div>
            )}
          </div>
        );
      })}
      <SupplementsSection payload={payload} setPayload={setPayload} coachId={coachId} studentId={studentId} />
    </Card>
  );
}

// ─── Auxiliares da seção de suplementos ─────────────────────────────────────

/**
 * Textarea que cresce com o texto (sem scroll horizontal) — para fórmulas longas.
 * Remede também quando a LARGURA muda (rotação do celular, redimensionar, fonte web carregando):
 * medir só ao digitar deixava a última linha cortada quando a quebra de linha mudava depois.
 */
function AutoGrowTextarea({
  value, onChange, placeholder, className,
}: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useLayoutEffect(fit, [value, fit]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    void (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts?.ready?.then(fit);
    if (typeof ResizeObserver === "undefined") return;
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);
  return (
    <Textarea
      ref={ref}
      rows={2}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn("min-h-[56px] resize-none overflow-hidden text-xs leading-snug break-words", className)}
    />
  );
}

const MOMENTS = ["Ao acordar (jejum)", "Manhã", "Tarde", "Noite", "Antes de dormir"];
const TRAINING_MOMENTS = ["Pré-treino", "Intra-treino", "Pós-treino"];
const SCHEDULE_OPTIONS = [...MOMENTS, ...TRAINING_MOMENTS];
const NO_SCHEDULE = "__none__";
const MEAL_PREFIX = "meal:";
const GOAL_CHIPS: readonly string[] = SUPPLEMENT_GOAL_CHIPS;

const trim = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * Horário gravado que não é uma das opções atuais (protocolo antigo ou importado, ex.: "Antes do treino").
 * O select o mostra como está — em vez de fingir "sem horário" — e ele só some quando o coach escolher outro.
 * "Outro"/vazio continuam valendo "sem horário" (é o que o aluno vê).
 */
const legacyTimingOf = (raw: unknown, known: string[]) => {
  const v = trim(raw);
  return v && !/^outros?$/i.test(v) && !known.includes(v) ? v : "";
};

// ─── SupplementsSection ──────────────────────────────────────────────────────

function SupplementsSection({
  payload,
  setPayload,
  coachId = null,
  studentId = null,
}: {
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  coachId?: string | null;
  studentId?: string | null;
}) {
  const [copyOpen, setCopyOpen] = useState(false);
  // "Desfazer" do toast: volta só os suplementos, sobre o protocolo como estiver na hora.
  const latest = useRef(payload);
  latest.current = payload;
  const copyFrom = (src: StudentSupplements, picked: Set<number>, mode: "add" | "replace") => {
    const before = { supplements: payload.supplements ?? [], supplementCombos: payload.supplementCombos ?? [] };
    const merged = mergeSupplements(before, src, picked, mode);
    setPayload({ ...payload, ...merged });
    setCopyOpen(false);
    toast.success(`${picked.size} suplemento${picked.size === 1 ? "" : "s"} de ${src.name} ${mode === "add" ? "adicionado" : "colocado"}${picked.size === 1 ? "" : "s"}. Revise e publique.`, {
      action: { label: "Desfazer", onClick: () => setPayload({ ...latest.current, ...before }) },
    });
  };
  const supplements = payload.supplements ?? [];
  const combos = payload.supplementCombos ?? [];

  const [comboDialogOpen, setComboDialogOpen] = useState(false);
  const [comboName, setComboName] = useState("");
  const [comboTiming, setComboTiming] = useState("Manhã");
  const [comboPicks, setComboPicks] = useState<Set<number>>(new Set());

  // Índices já usados em algum combo (para exibir separado)
  const boundSet = new Set<number>();
  combos.forEach((c) => (c.supplementIndexes || []).forEach((i) => boundSet.add(i)));
  const unboundIndexes = supplements
    .map((_, i) => i)
    .filter((i) => !boundSet.has(i));

  const setSupplements = (next: typeof supplements) =>
    setPayload({ ...payload, supplements: next });

  const setCombos = (next: typeof combos) =>
    setPayload({ ...payload, supplementCombos: next });

  // Cards recolhidos/expandidos: com vários itens, cada card vira 1 linha compacta até ser aberto.
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [detailsOpen, setDetailsOpen] = useState<Set<number>>(new Set());
  const isCardOpen = (si: number) => supplements.length <= 1 || expanded.has(si);
  const toggleSet = (setter: typeof setExpanded, si: number) =>
    setter((prev) => {
      const n = new Set(prev);
      if (n.has(si)) n.delete(si); else n.add(si);
      return n;
    });

  // Ao editar um item, o tipo efetivo (inclusive o inferido de protocolos antigos) passa a ser
  // gravado — só então "outros"/"produtos_naturais" deixam de existir naquele item.
  const updSupp = (si: number, patch: Partial<(typeof supplements)[number]> & Record<string, unknown>) => {
    const n = [...supplements];
    n[si] = { ...n[si], purchaseType: persistedPurchaseType(n[si] as any), ...patch } as any;
    setSupplements(n);
  };

  const addSupplement = () => {
    // Com 1 item o card ficava sempre aberto; ao entrar o 2º, o 1º continua aberto (não "some" na cara do coach).
    setExpanded((prev) => {
      const n = new Set(prev);
      if (supplements.length === 1) n.add(0);
      n.add(supplements.length);
      return n;
    });
    setSupplements([
      ...supplements,
      { name: "", dose: "", timing: "", notes: "", mealRef: "", objective: "outro", needsPurchase: true, purchaseType: "manipulacao", posology: "1 dose" } as any,
    ]);
  };

  const removeSupplement = (si: number) => {
    const remap = (prev: Set<number>) => new Set([...prev].filter((i) => i !== si).map((i) => (i > si ? i - 1 : i)));
    setExpanded(remap);
    setDetailsOpen(remap);
    const nextSupps = supplements.filter((_, j) => j !== si);
    // Remapear índices dos combos: remove o que sumiu; decrementa os maiores.
    const nextCombos = combos
      .map((c) => ({
        ...c,
        supplementIndexes: (c.supplementIndexes || [])
          .filter((i) => i !== si)
          .map((i) => (i > si ? i - 1 : i)),
      }))
      .filter((c) => (c.supplementIndexes || []).length > 0);
    setPayload({
      ...payload,
      supplements: nextSupps,
      supplementCombos: nextCombos,
    });
  };

  const openComboDialog = () => {
    setComboName("");
    setComboTiming("Manhã");
    setComboPicks(new Set());
    setComboDialogOpen(true);
  };

  const togglePick = (i: number) => {
    setComboPicks((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const confirmCombo = () => {
    if (comboPicks.size < 2) {
      toast.error("Selecione ao menos 2 suplementos para formar um combo.");
      return;
    }
    if (!comboName.trim()) {
      toast.error("Dê um nome ao combo.");
      return;
    }
    setCombos([
      ...combos,
      {
        name: comboName.trim(),
        timing: comboTiming,
        supplementIndexes: Array.from(comboPicks).sort((a, b) => a - b),
      },
    ]);
    setComboDialogOpen(false);
  };

  const removeCombo = (ci: number) => {
    // Desfaz o combo — os suplementos voltam a aparecer soltos.
    setCombos(combos.filter((_, j) => j !== ci));
  };

  const updCombo = (ci: number, patch: Partial<(typeof combos)[number]>) => {
    const n = [...combos];
    n[ci] = { ...n[ci], ...patch };
    setCombos(n);
  };

  const COMBO_TIMINGS = SCHEDULE_OPTIONS;
  const mealNames = (payload.meals ?? []).map((mm, mi) => mm.name || `Refeição ${mi + 1}`);

  // Dias da semana (opcional): o item só aparece em "Hoje" nos dias marcados.
  const WEEKDAYS = [
    { key: "seg", label: "Seg" }, { key: "ter", label: "Ter" }, { key: "qua", label: "Qua" },
    { key: "qui", label: "Qui" }, { key: "sex", label: "Sex" }, { key: "sab", label: "Sáb" },
    { key: "dom", label: "Dom" },
  ];

  const renderSupplementCard = (si: number) => {
    const s = supplements[si] as any;
    if (!s) return null;
    const kind: SupplementKind = resolveSupplementKind(s);
    const isManip = kind === "manipulacao";
    const open = isCardOpen(si);
    const weekly: string[] = (s.weeklyFrequency as string[]) || [];
    // Default true: itens antigos (sem o campo) também entram na cotação/compra.
    const needsPurchase = s.needsPurchase !== false;
    const goals = supplementGoals(s);
    // Objetivo antigo (campo `objective` sem chip correspondente): só aviso, até o coach escolher os chips.
    const legacyGoals = Array.isArray(s.goals) ? [] : goals.filter((g) => !GOAL_CHIPS.includes(g));
    const detailsFilled = !!(trim(s.studentAlias) || goals.length || weekly.length);
    const toggleDay = (d: string) =>
      updSupp(si, { weeklyFrequency: weekly.includes(d) ? weekly.filter((x) => x !== d) : [...weekly, d] });
    const toggleGoal = (g: string) => {
      // Base = escolha explícita do coach; em item antigo, os chips que já aparecem marcados (senão o 1º clique "não faz nada").
      const base: string[] = Array.isArray(s.goals) ? s.goals : goals.filter((x) => GOAL_CHIPS.includes(x));
      updSupp(si, { goals: base.includes(g) ? base.filter((x) => x !== g) : [...base, g] });
    };

    // Trocar o tipo leva a posologia/dose junto — nada fica escondido num campo que o card novo não mostra.
    const setKind = (k: SupplementKind) => {
      const usage = trim(s.posology) || trim(s.dose);
      if (k === "manipulacao") updSupp(si, { purchaseType: k, posology: usage || "1 dose" });
      else if (k === kind) updSupp(si, { purchaseType: k });
      else updSupp(si, { purchaseType: k, dose: trim(s.dose) || usage, posology: undefined });
    };

    // Agendamento unificado: momento do dia / refeição da dieta / treino num único select.
    const mealRef = trim(s.mealRef);
    const staleMeal = !!mealRef && !mealNames.includes(mealRef);
    const legacyTiming = mealRef ? "" : legacyTimingOf(s.timing, SCHEDULE_OPTIONS);
    const scheduleValue = mealRef
      ? `${MEAL_PREFIX}${mealRef}`
      : legacyTiming || (SCHEDULE_OPTIONS.includes(s.timing) ? s.timing : NO_SCHEDULE);
    const setSchedule = (v: string) => {
      if (v === NO_SCHEDULE) updSupp(si, { timing: "", mealRef: "" });
      else if (v.startsWith(MEAL_PREFIX)) updSupp(si, { timing: "Com refeição", mealRef: v.slice(MEAL_PREFIX.length) });
      else updSupp(si, { timing: v, mealRef: "" });
    };
    const scheduleLabel = mealRef ? `Com ${mealRef}` : scheduleValue !== NO_SCHEDULE ? s.timing : "";

    return (
      <Card key={si} className="bg-card/60 border-border p-3">
        {/* Header: tipo (segmentado) · cotação · recolher · excluir */}
        <div className="flex items-center gap-2 flex-wrap">
          <div role="group" aria-label="Tipo do suplemento" className="inline-flex rounded-md border border-border overflow-hidden">
            {SUPPLEMENT_PURCHASE_TYPES.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={kind === o.value}
                onClick={() => setKind(o.value)}
                className={cn(
                  "px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  kind === o.value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={needsPurchase}
              onChange={(e) => updSupp(si, { needsPurchase: e.target.checked })}
              className="accent-primary w-3.5 h-3.5"
            />
            Incluir na cotação/compra
          </label>
          <div className="ml-auto flex items-center gap-1">
            {supplements.length > 1 && (
              <button
                type="button"
                onClick={() => toggleSet(setExpanded, si)}
                aria-expanded={open}
                aria-label={open ? "Recolher suplemento" : "Expandir suplemento"}
                className="text-muted-foreground hover:text-foreground p-1.5"
              >
                <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")} />
              </button>
            )}
            <button
              type="button"
              onClick={() => removeSupplement(si)}
              className="text-muted-foreground hover:text-destructive p-1.5"
              title="Remover suplemento"
              aria-label="Remover suplemento"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!open && (
          <button
            type="button"
            onClick={() => toggleSet(setExpanded, si)}
            className="mt-2 w-full text-left text-xs text-foreground/90 truncate"
          >
            <span className="font-semibold">{s.studentAlias?.trim() || s.name?.trim() || "(sem nome)"}</span>
            {scheduleLabel && <span className="text-muted-foreground"> · {scheduleLabel}</span>}
          </button>
        )}

        {open && (
          <div className="mt-2 space-y-2">
            {/* Corpo adaptativo por tipo */}
            {isManip ? (
              <>
                <AutoGrowTextarea
                  value={s.name ?? ""}
                  onChange={(v) => updSupp(si, { name: v })}
                  placeholder="Fórmula completa — separe os ativos com +  (ex.: Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg + Metilcobalamina (B12) 2 mg)"
                />
                <div className="flex items-center gap-1 flex-wrap">
                  {PHARMACEUTICAL_FORMS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={s.pharmaceuticalForm === f.value}
                      onClick={() => updSupp(si, { pharmaceuticalForm: s.pharmaceuticalForm === f.value ? undefined : f.value })}
                      className={cn(
                        "px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors",
                        s.pharmaceuticalForm === f.value
                          ? "bg-primary/15 border-primary/50 text-primary"
                          : "border-border text-muted-foreground hover:bg-accent",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={s.posology ?? s.dose ?? ""}
                    onChange={(e) => updSupp(si, { posology: e.target.value })}
                    placeholder="Posologia (1 dose)"
                    className="h-8 text-xs"
                    aria-label="Posologia"
                  />
                  <Input
                    value={s.quoteQuantity ?? ""}
                    onChange={(e) => updSupp(si, { quoteQuantity: e.target.value })}
                    placeholder="Qtd. cotação"
                    className="h-8 text-xs min-w-0"
                    aria-label="Quantidade para cotação"
                  />
                </div>
                <div className="flex gap-1 flex-wrap">
                  {QUOTE_QUANTITY_PRESETS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updSupp(si, { quoteQuantity: q })}
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors",
                        s.quoteQuantity === q ? "bg-primary/15 border-primary/50 text-primary" : "border-border text-muted-foreground hover:bg-accent",
                      )}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-[1fr_120px] gap-2">
                <Input
                  value={s.name ?? ""}
                  onChange={(e) => updSupp(si, { name: e.target.value })}
                  placeholder="Nome do suplemento"
                  className="h-8 text-xs"
                />
                <Input
                  value={s.dose ?? ""}
                  onChange={(e) => updSupp(si, { dose: e.target.value })}
                  placeholder="Dose (5g, 1 scoop)"
                  className="h-8 text-xs"
                />
              </div>
            )}

            {/* Agendamento unificado + observação de uso */}
            <div className="grid grid-cols-2 gap-2">
              <Select value={scheduleValue} onValueChange={setSchedule}>
                <SelectTrigger className="h-8 text-xs" aria-label="Quando tomar"><SelectValue placeholder="Quando tomar" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SCHEDULE} className="text-xs">— sem horário —</SelectItem>
                  {legacyTiming && <SelectItem value={legacyTiming} className="text-xs">{legacyTiming} (atual)</SelectItem>}
                  {staleMeal && <SelectItem value={`${MEAL_PREFIX}${mealRef}`} className="text-xs">{mealRef} (fora da dieta)</SelectItem>}
                  <SelectGroup>
                    <SelectLabel className="text-[10px]">Momentos do dia</SelectLabel>
                    {MOMENTS.map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}
                  </SelectGroup>
                  {(payload.meals ?? []).length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="text-[10px]">Refeições da dieta</SelectLabel>
                      {(payload.meals ?? []).map((mm, mi) => (
                        <SelectItem key={mi} value={`${MEAL_PREFIX}${mealNames[mi]}`} className="text-xs">
                          {mealNames[mi]}{mm.time ? ` (${mm.time})` : ""}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  <SelectGroup>
                    <SelectLabel className="text-[10px]">Treino</SelectLabel>
                    {TRAINING_MOMENTS.map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Input
                value={s.notes ?? ""}
                onChange={(e) => updSupp(si, { notes: e.target.value })}
                placeholder="Observação de uso"
                className="h-8 text-xs"
                aria-label="Observação de uso"
              />
            </div>

            {/* Detalhes opcionais (fechado por padrão) */}
            <button
              type="button"
              onClick={() => toggleSet(setDetailsOpen, si)}
              aria-expanded={detailsOpen.has(si)}
              className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              {detailsOpen.has(si) ? "− Detalhes opcionais" : `+ Detalhes opcionais${detailsFilled ? " •" : ""}`}
            </button>
            {detailsOpen.has(si) && (
              <div className="space-y-2 rounded-md border border-border/40 bg-muted/20 p-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Apelido no app do aluno</Label>
                  <Input
                    value={s.studentAlias ?? ""}
                    onChange={(e) => updSupp(si, { studentAlias: e.target.value })}
                    placeholder="Ex.: Sublingual Manhã"
                    className="h-8 text-xs mt-0.5"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Objetivo</Label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {SUPPLEMENT_GOAL_CHIPS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={goals.includes(g)}
                        onClick={() => toggleGoal(g)}
                        className={cn(
                          "px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors",
                          goals.includes(g) ? "bg-primary/15 border-primary/50 text-primary" : "border-border text-muted-foreground hover:bg-accent",
                        )}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  {legacyGoals.length > 0 && (
                    <p className="text-[10px] text-muted-foreground mt-1">Objetivo anterior: {legacyGoals.join(", ")}</p>
                  )}
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Dias da semana (vazio = todos os dias)</Label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {WEEKDAYS.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        aria-pressed={weekly.includes(d.key)}
                        onClick={() => toggleDay(d.key)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                          weekly.includes(d.key)
                            ? "bg-primary/15 border-primary/50 text-primary"
                            : "border-border text-muted-foreground hover:bg-accent"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="border-t border-border/40 pt-4 space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Label className="text-sm font-semibold flex items-center gap-2">
          <Pill className="w-4 h-4 text-primary" /> Suplementos prescritos
        </Label>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={openComboDialog}
            disabled={unboundIndexes.length < 2}
            title={unboundIndexes.length < 2 ? "Cadastre ao menos 2 suplementos livres" : "Agrupar suplementos em um combo"}
          >
            <Sparkles className="w-3 h-3 mr-1" /> Criar combo
          </Button>
          {coachId && studentId && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCopyOpen(true)} data-testid="supplement-copy-open">
              <Copy className="w-3 h-3 mr-1" /> Copiar de outro aluno
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={addSupplement}>
            <Plus className="w-3 h-3 mr-1" /> Suplemento
          </Button>
        </div>
      </div>
      {copyOpen && coachId && studentId && (
        <SupplementCopyDialog
          open={copyOpen}
          onOpenChange={setCopyOpen}
          coachId={coachId}
          studentId={studentId}
          current={(payload.supplements ?? []).filter((s) => String(s?.name ?? "").trim())}
          onConfirm={copyFrom}
        />
      )}

      {supplements.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          Por padrão, todos os itens entram nos botões de cópia do aluno — desmarque "Incluir na cotação/compra" nos que não precisam ser comprados agora.
        </p>
      )}

      {supplements.length === 0 && (
        <p className="text-xs text-muted-foreground italic text-center py-3 border border-dashed border-border/40 rounded-lg">
          Nenhum suplemento cadastrado.
        </p>
      )}

      {/* Combos */}
      {combos.map((c, ci) => (
        <Card key={`combo-${ci}`} className="bg-primary/5 border-primary/30 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={c.name}
              onChange={(e) => updCombo(ci, { name: e.target.value })}
              placeholder="Nome do combo (ex.: Combo Manhã)"
              className="h-8 text-xs font-semibold"
            />
            <Select
              value={legacyTimingOf(c.timing, COMBO_TIMINGS) || (COMBO_TIMINGS.includes(c.timing) ? c.timing : NO_SCHEDULE)}
              onValueChange={(v) => updCombo(ci, { timing: v === NO_SCHEDULE ? "" : v })}
            >
              <SelectTrigger className="h-8 text-xs w-40" aria-label="Horário do combo"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SCHEDULE} className="text-xs">— sem horário —</SelectItem>
                {legacyTimingOf(c.timing, COMBO_TIMINGS) && (
                  <SelectItem value={legacyTimingOf(c.timing, COMBO_TIMINGS)} className="text-xs">
                    {legacyTimingOf(c.timing, COMBO_TIMINGS)} (atual)
                  </SelectItem>
                )}
                {COMBO_TIMINGS.map((t) => (
                  <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <button
              onClick={() => removeCombo(ci)}
              className="text-muted-foreground hover:text-destructive p-1.5"
              title="Desfazer combo"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2 pl-2 border-l-2 border-primary/30">
            {(c.supplementIndexes || []).map((si) => renderSupplementCard(si))}
          </div>
        </Card>
      ))}

      {/* Suplementos soltos */}
      {unboundIndexes.map((si) => renderSupplementCard(si))}

      {/* Dialog: criar combo */}
      <Dialog open={comboDialogOpen} onOpenChange={setComboDialogOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Criar combo de suplementos</DialogTitle>
            <DialogDescription className="text-xs">
              Agrupe 2 ou mais suplementos com um horário/momento único.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Nome do combo</Label>
              <Input
                value={comboName}
                onChange={(e) => setComboName(e.target.value)}
                placeholder="Ex.: Combo Manhã"
                className="h-9 text-sm mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Horário/momento</Label>
              <Select value={comboTiming} onValueChange={setComboTiming}>
                <SelectTrigger className="h-9 text-sm mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COMBO_TIMINGS.map((t) => (
                    <SelectItem key={t} value={t} className="text-sm">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Suplementos ({comboPicks.size} selecionado{comboPicks.size === 1 ? "" : "s"})</Label>
              <div className="mt-1 max-h-56 overflow-y-auto space-y-1 rounded-md border border-border p-2">
                {unboundIndexes.length === 0 && (
                  <p className="text-xs italic text-muted-foreground py-2 text-center">
                    Nenhum suplemento livre disponível.
                  </p>
                )}
                {unboundIndexes.map((i) => {
                  const s = supplements[i];
                  const usage = supplementUsageLine(s as any);
                  return (
                    <label
                      key={i}
                      className="flex items-start gap-2 text-xs py-1 px-1 rounded hover:bg-muted/50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={comboPicks.has(i)}
                        onChange={() => togglePick(i)}
                        className="accent-primary mt-0.5 shrink-0"
                      />
                      <span className="flex-1 min-w-0 whitespace-pre-wrap break-words">
                        {trim((s as any).studentAlias) || s.name || <span className="italic text-muted-foreground">(sem nome)</span>}
                        {usage ? <span className="text-muted-foreground"> — {usage}</span> : null}
                      </span>
                    </label>

                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => setComboDialogOpen(false)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={confirmCombo}>
                <Sparkles className="w-3.5 h-3.5 mr-1" /> Criar combo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default GuidelinesTab;
