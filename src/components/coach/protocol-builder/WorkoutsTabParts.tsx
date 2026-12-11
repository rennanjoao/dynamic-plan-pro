/**
 * Peças do editor de treinos (aba Treinos do protocolo), da limpeza aprovada
 * pelo Rennan em 20/11/2026:
 *  - WeekStripEditor: a faixa da semana é o ÚNICO lugar de escolher o treino
 *    de cada dia (clica no dia) e o carbo (clica no carbo).
 *  - WorkoutMenu / ExerciseMenu: ações num menu ⋯ (em vez de 5-6 ícones).
 *  - RxInput: campo de séries/reps/cadência/descanso com rótulo no celular e
 *    marca de exceção quando a periodização está ligada.
 *  - CardioSection: aeróbicos num lugar só, vinculados a treino, a qualquer
 *    dia da semana (inclusive descanso) ou sem vínculo.
 *  - O botão "Modelos" agora é o ModelsMenu (mesmo botão em todas as abas).
 */
import { RX_PRESETS, parseRxInput, type RxPatch } from "@/lib/rxPresets";
import { useRef, useState } from "react";
import {
  Activity, ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, Copy, Flame, MoreHorizontal, Plus,
  Repeat2, StretchHorizontal, Trash2,
  Link2, Unlink2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CARB_LABEL, DAY_KEYS, normalizeCarb } from "@/lib/weekCycle";
import { INVERT_LABEL, INVERT_OPTIONS, type InvertMode } from "@/lib/workoutInversion";
import type { ProtocolPayload } from "@/lib/protocolSchema";
import { DAY_LABEL, cardioFromLink, cardioLinkValue } from "@/lib/cardioLink";
import {
  EXERCISE_FLAGS, EXERCISE_FLAG_INFO, EXERCISE_FLAG_SCOPES, EXERCISE_FLAG_SCOPE_LABEL, RIR_DEFINITION,
  effectiveFlagScope, flagInfoOf, type ExerciseFlag, type ExerciseFlagScope,
} from "@/lib/exerciseFlags";
import { FLAG_TONE } from "@/components/shared/exerciseFlagTone";
import { cadenceNote } from "@/lib/cadence";

/** Tipos de aeróbico do construtor (o aluno vê o nome como está aqui). */
export const CARDIO_TYPES = ["AEJ", "LISS", "HIIT", "Caminhada", "Bicicleta", "Escada", "Elíptico", "Outro"] as const;

const ABBR: Record<string, string> = { seg: "Seg", ter: "Ter", qua: "Qua", qui: "Qui", sex: "Sex", sab: "Sáb", dom: "Dom" };

// ── Faixa da semana ──────────────────────────────────────────────────────────

export function WeekStripEditor({
  workouts,
  weekDays,
  carbCycle,
  today,
  letterOf,
  onSetDay,
  onCycleCarb,
  showCarb = true,
  onOpenMacros,
}: {
  workouts: Array<{ key?: string; focus?: string }>;
  weekDays: Record<string, string>;
  carbCycle: Record<string, unknown>;
  today: string;
  letterOf: (workoutKey: string) => string;
  /** value "" = sem treino definido; "REST" = descanso. */
  onSetDay: (day: string, value: string) => void;
  onCycleCarb: (day: string) => void;
  /**
   * Carbo por dia só aparece com o ciclo ligado (aba Macros). Desligado, os
   * selos "BASE" não faziam nada para o aluno — e clicar neles confundia.
   */
  showCarb?: boolean;
  /** Atalho "ligar em Macros" quando o ciclo está desligado. */
  onOpenMacros?: () => void;
}) {
  const [openDay, setOpenDay] = useState<string | null>(null);
  return (
    <Card className="bg-card/40 border-border p-2.5" data-testid="week-strip">
      <div className="flex items-center justify-between mb-1.5 px-1 gap-2">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Semana</p>
        <p className="text-[11px] text-muted-foreground text-right">
          Toque no dia para escolher o treino
          {showCarb ? " · no carbo para Alto · Base · Baixo" : (
            <>
              {" · ciclo de carbo desligado"}
              {onOpenMacros && (
                <> (<button type="button" onClick={onOpenMacros} className="underline underline-offset-2 hover:text-foreground" data-testid="week-strip-open-macros">ligar em Macros</button>)</>
              )}
            </>
          )}
        </p>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {DAY_KEYS.map((k) => {
          const carb = normalizeCarb(carbCycle?.[k]);
          const wk = weekDays[k] ?? "";
          const label = wk === "REST" ? "Desc." : wk ? letterOf(wk) : "—";
          return (
            <div
              key={k}
              className={cn(
                "rounded-lg border bg-background/60 px-0.5 py-1 flex flex-col items-center gap-0.5",
                k === today ? "border-[#CC0000]" : "border-border/40",
              )}
            >
              <Popover open={openDay === k} onOpenChange={(v) => setOpenDay(v ? k : null)}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="w-full flex flex-col items-center rounded-md hover:bg-muted/60 py-0.5"
                    title={`${DAY_LABEL[k]}: escolher treino`}
                    data-testid={`day-${k}`}
                  >
                    <span className="text-[11px] uppercase text-muted-foreground tracking-wider">{ABBR[k]}</span>
                    <span className={cn("text-[12px] font-bold leading-none", wk === "REST" ? "text-muted-foreground" : "text-foreground")}>{label}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-1" align="center">
                  <p className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">{DAY_LABEL[k]}</p>
                  {workouts.map((w) => {
                    const key = String(w.key ?? "");
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => { onSetDay(k, key); setOpenDay(null); }}
                        className={cn("w-full text-left rounded px-2 py-1.5 text-sm hover:bg-muted", wk === key && "bg-primary/10 text-primary font-semibold")}
                        data-testid={`day-${k}-opt-${key}`}
                      >
                        Treino {letterOf(key)}{w.focus ? <span className="text-muted-foreground font-normal"> · {w.focus}</span> : null}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => { onSetDay(k, "REST"); setOpenDay(null); }}
                    className={cn("w-full text-left rounded px-2 py-1.5 text-sm hover:bg-muted", wk === "REST" && "bg-primary/10 text-primary font-semibold")}
                    data-testid={`day-${k}-opt-REST`}
                  >
                    Descanso
                  </button>
                  {wk && (
                    <button
                      type="button"
                      onClick={() => { onSetDay(k, ""); setOpenDay(null); }}
                      className="w-full text-left rounded px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                    >
                      Limpar dia
                    </button>
                  )}
                </PopoverContent>
              </Popover>
              {showCarb && (
              <button
                type="button"
                onClick={() => onCycleCarb(k)}
                title={`Carbo ${CARB_LABEL[carb]} — toque para alternar`}
                className={cn(
                  "text-[11px] font-bold uppercase tracking-wider px-1 py-px rounded border leading-none",
                  carb === "high"
                    ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/40"
                    : "bg-muted/40 text-muted-foreground border-border/50",
                )}
                data-testid={`carb-${k}`}
              >
                {CARB_LABEL[carb]}
              </button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ── Menu ⋯ do treino ────────────────────────────────────────────────────────

export function WorkoutMenu({
  letter,
  invertMode,
  canMoveUp,
  canMoveDown,
  onInvert,
  onInvertAll,
  onDuplicate,
  onMove,
  onDelete,
}: {
  letter: string;
  invertMode: InvertMode;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onInvert: (m: InvertMode) => void;
  onInvertAll: () => void;
  onDuplicate: () => void;
  onMove: (dir: "up" | "down") => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0" aria-label={`Opções do Treino ${letter}`} data-testid={`workout-menu-${letter}`}>
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <ArrowUpDown className="w-4 h-4 mr-2" /> Inverter a ordem
            {invertMode !== "off" && <span className="ml-auto text-[11px] text-primary">ligado</span>}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-64">
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">Mobilidade continua sempre antes.</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={invertMode} onValueChange={(v) => onInvert(v as InvertMode)}>
              {INVERT_OPTIONS.map((o) => (
                <DropdownMenuRadioItem key={o.value} value={o.value} className="flex-col items-start" data-testid={`invert-${letter}-${o.value}`}>
                  <span className="text-xs font-medium">{o.label}</span>
                  <span className="text-[11px] text-muted-foreground">{o.hint}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onInvertAll} className="text-xs" data-testid={`invert-all-from-${letter}`}>
              Usar esta regra em todos os treinos
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onClick={onDuplicate}><Copy className="w-4 h-4 mr-2" /> Duplicar treino</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove("up")} disabled={!canMoveUp}><ArrowUp className="w-4 h-4 mr-2" /> Mover para cima</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove("down")} disabled={!canMoveDown}><ArrowDown className="w-4 h-4 mr-2" /> Mover para baixo</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
          <Trash2 className="w-4 h-4 mr-2" /> Excluir treino
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Selo discreto no cabeçalho quando a ordem do treino inverte. */
export function InvertBadge({ mode }: { mode: InvertMode }) {
  if (mode === "off") return null;
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full border border-primary/40 bg-primary/5 px-1.5 py-0.5 text-[11px] font-semibold text-primary shrink-0"
      title={`Inverte a ordem: ${INVERT_LABEL[mode].toLowerCase()}`}
      data-testid="invert-badge"
    >
      <ArrowUpDown className="w-3 h-3" /> inverte
    </span>
  );
}

// ── Menu ⋯ do exercício ─────────────────────────────────────────────────────

export function ExerciseMenu({
  name,
  substitutesCount,
  canMoveUp,
  canMoveDown,
  onAlternatives,
  onToMobility,
  onMove,
  onDelete,
  onLinkNext,
  onUnlink,
  flag,
  onFlag,
}: {
  name: string;
  substitutesCount: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onAlternatives: () => void;
  onToMobility: () => void;
  onMove: (dir: "up" | "down") => void;
  onDelete: () => void;
  /** Juntar com o próximo exercício de força em bi-set (ausente = não dá). */
  onLinkNext?: () => void;
  /** Desfazer o bi-set deste exercício (ausente = não está em bi-set). */
  onUnlink?: () => void;
  /** Sinalização de esforço atual e o pedido para escolher outra (ausente = o menu não oferece). */
  flag?: ExerciseFlag;
  onFlag?: () => void;
}) {
  // Itens que abrem uma janelinha: o foco não volta para o botão ⋯ (senão a janelinha fecha).
  const openingAlternatives = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0" aria-label={`Opções de ${name || "exercício"}`} data-testid="exercise-menu">
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={(event) => {
        if (openingAlternatives.current) { event.preventDefault(); openingAlternatives.current = false; }
      }}>
        <DropdownMenuItem onClick={() => { openingAlternatives.current = true; onAlternatives(); }}>
          <Repeat2 className="w-4 h-4 mr-2" /> Alternativas para a aluna
          {substitutesCount > 0 && <span className="ml-auto text-[11px] text-primary">{substitutesCount}</span>}
        </DropdownMenuItem>
        {onFlag && (
          <DropdownMenuItem onClick={() => { openingAlternatives.current = true; onFlag(); }} data-testid="exercise-flag-menu">
            <Flame className="w-4 h-4 mr-2" /> Sinalização
            {flag && <span className="ml-auto text-[11px] text-primary">ligada</span>}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onToMobility}><StretchHorizontal className="w-4 h-4 mr-2" /> Mover para mobilidade</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove("up")} disabled={!canMoveUp}><ArrowUp className="w-4 h-4 mr-2" /> Subir</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove("down")} disabled={!canMoveDown}><ArrowDown className="w-4 h-4 mr-2" /> Descer</DropdownMenuItem>
        {(onLinkNext || onUnlink) && <DropdownMenuSeparator />}
        {onLinkNext && (
          <DropdownMenuItem onClick={onLinkNext} data-testid="exercise-link-next">
            <Link2 className="w-4 h-4 mr-2" /> Juntar com o próximo (bi-set)
          </DropdownMenuItem>
        )}
        {onUnlink && (
          <DropdownMenuItem onClick={onUnlink} data-testid="exercise-unlink">
            <Unlink2 className="w-4 h-4 mr-2" /> Separar do bi-set
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive" data-testid="exercise-delete">
          <Trash2 className="w-4 h-4 mr-2" /> Excluir exercício
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Sinalização de esforço do exercício (escala RIR) ─────────────────────────

/**
 * Janelinha para escolher a sinalização (um nível RIR por exercício) e em quais séries vale,
 * embaixo do nome do exercício. Abre pelo menu ⋯ ou tocando no selo da linha.
 * Escolher o nível aplica e fecha (o padrão de séries já é o seguro: RIR 0 só na última);
 * mudar "Vale para" aplica na hora e mantém aberta. Controlada por quem a usa (open/onOpenChange).
 * Precisa estar dentro de um elemento `relative`: ela se ancora na base dele.
 */
export function ExerciseFlagPicker({
  open,
  onOpenChange,
  flag,
  scope,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flag: ExerciseFlag | undefined;
  /** Escolha explícita do coach (undefined = padrão do nível). */
  scope: ExerciseFlagScope | undefined;
  /**
   * `flag` undefined = tirar a sinalização. Trocar de nível volta as séries ao padrão do novo nível
   * (RIR 0 nunca herda "todas as séries" por engano); `flagScope` só vai quando o coach mexe nele.
   */
  onChange: (patch: { flag?: ExerciseFlag; flagScope?: ExerciseFlagScope }) => void;
}) {
  const shownScope = flag ? effectiveFlagScope(flag, scope) : undefined;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-0" />
      </PopoverAnchor>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-1.5" data-testid="exercise-flag-picker">
        <p className="px-2 pb-1.5 pt-1 text-[11px] leading-snug text-muted-foreground">
          {RIR_DEFINITION} A aluna vê um selo neste exercício.
        </p>
        <div role="radiogroup" aria-label="Sinalização do exercício" className="space-y-0.5">
          <FlagOption
            testId="exercise-flag-none"
            selected={!flag}
            onSelect={() => { onChange({ flag: undefined, flagScope: undefined }); onOpenChange(false); }}
            title="Sem sinalização"
          />
          {EXERCISE_FLAGS.map((f) => (
            <FlagOption
              key={f}
              testId={`exercise-flag-${f}`}
              selected={f === flag}
              onSelect={() => { onChange(f === flag ? { flag: f } : { flag: f, flagScope: undefined }); onOpenChange(false); }}
              title={EXERCISE_FLAG_INFO[f].label}
              hint={EXERCISE_FLAG_INFO[f].summary}
              dotClass={FLAG_TONE[EXERCISE_FLAG_INFO[f].tone].dot}
            />
          ))}
        </div>
        {flag && shownScope && (
          <div className="mt-1.5 border-t pt-1.5">
            <p className="px-2 pb-1 text-[11px] text-muted-foreground">Vale para</p>
            <div role="radiogroup" aria-label="Em quais séries vale" className="grid grid-cols-2 gap-1 px-1 pb-1">
              {EXERCISE_FLAG_SCOPES.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  role="radio"
                  aria-checked={sc === shownScope}
                  data-testid={`exercise-flag-scope-${sc}`}
                  onClick={() => onChange({ flag, flagScope: sc })}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    sc === shownScope ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-accent",
                  )}
                >
                  {EXERCISE_FLAG_SCOPE_LABEL[sc].coach}
                </button>
              ))}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function FlagOption({
  testId, selected, onSelect, title, hint, dotClass,
}: { testId: string; selected: boolean; onSelect: () => void; title: string; hint?: string; dotClass?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-testid={testId}
      className={cn(
        "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "bg-primary/10",
      )}
    >
      <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-primary", !selected && "invisible")} aria-hidden="true" />
      {dotClass && <span className={cn("mt-1 h-2.5 w-2.5 shrink-0 rounded-full", dotClass)} aria-hidden="true" />}
      <span className="min-w-0">
        <span className="block text-xs font-medium">{title}</span>
        {hint && <span className="block text-[11px] leading-snug text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/**
 * Selo da linha do exercício, só quando há sinalização (sem sinalização, a linha não ganha nada).
 * Mostra o nível colorido e em quais séries vale; tocar abre a janelinha para trocar ou tirar.
 */
export function ExerciseFlagPill({ exercise, onOpen }: { exercise: { flag?: unknown; flagScope?: unknown }; onOpen: () => void }) {
  const info = flagInfoOf(exercise);
  if (!info) return null;
  const tone = FLAG_TONE[info.tone];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tone.chip)}
      aria-label={`Sinalização: ${info.summaryLine}. Tocar para mudar ou tirar`}
      aria-haspopup="dialog"
      data-testid="exercise-flag-pill"
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} aria-hidden="true" />
      {info.badge} · {EXERCISE_FLAG_SCOPE_LABEL[info.scope].coach.toLowerCase()}
      <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
    </button>
  );
}

// ── Campo de prescrição ─────────────────────────────────────────────────────

const RX_LABEL = { sets: "Séries", reps: "Reps", cadence: "Cadência", rest: "Descanso" } as const;

export function RxInput({
  field,
  value,
  placeholder,
  exception,
  mixed,
  weekHint,
  onChange,
  onPatch,
}: {
  field: keyof typeof RX_LABEL;
  /** Periodização ligada: valores das semanas 1→4, só na dica (não polui a tela). */
  weekHint?: string;
  value: string;
  placeholder: string;
  /** Periodização ligada e o coach digitou: vale nas 4 semanas para este exercício. */
  exception?: boolean;
  /** Periodização ligada e a exceção muda de semana para semana. */
  mixed?: boolean;
  onChange: (v: string) => void;
  /** Grava vários campos de uma vez (atalho "4×10-12" ou leitura de "4x10-12" digitado). */
  onPatch?: (patch: RxPatch) => void;
}) {
  const [focused, setFocused] = useState(false);
  const presets = RX_PRESETS[field];
  const apply = (patch: RxPatch) => (onPatch ? onPatch(patch) : patch[field] !== undefined && onChange(patch[field]!));

  return (
    <label className="relative block min-w-0">
      <span className="md:hidden block text-[11px] uppercase tracking-wide text-muted-foreground mb-0.5">{RX_LABEL[field]}</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          // Traduz o que foi digitado: "4x10-12" → séries + reps, "60" → "60s", "10 a 12" → "10-12".
          const parsed = parseRxInput(field, e.target.value);
          if (parsed) apply(parsed);
        }}
        placeholder={mixed ? "varia" : placeholder}
        aria-label={RX_LABEL[field]}
        title={
          exception || mixed
            ? "Exceção deste exercício (vale nas semanas da periodização). Apague para voltar ao valor da semana."
            : weekHint
              ? `Vazio: segue a periodização (semanas 1 → 4: ${weekHint}). Digite para valer só neste exercício.`
              : field === "cadence"
                ? cadenceNote(value) ?? undefined // a aluna vê esta observação dentro do quadro da cadência
                : undefined
        }
        className={cn("h-8 text-base md:text-sm", (exception || mixed) && "border-primary/70 bg-primary/5")}
        data-testid={`rx-${field}`}
        data-exception={exception || mixed ? "true" : undefined}
      />
      {focused && presets.length > 0 && (
        <div
          className={cn(
            "absolute top-full z-30 mt-1 flex w-max max-w-[260px] flex-wrap gap-1 rounded-md border border-border bg-popover p-1.5 shadow-lg animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none",
            presets.some((p) => p.hint) && "min-w-[230px]",
            // Campos da direita abrem a lista para a esquerda (no celular não sai da tela).
            field === "cadence" || field === "rest" ? "right-0" : "left-0",
          )}
          role="listbox"
          aria-label={`Atalhos de ${RX_LABEL[field].toLowerCase()}`}
          data-testid={`rx-presets-${field}`}
        >
          {/* Opções padronizadas (cadência): nome + observação que a aluna vai ver embaixo. */}
          {presets.filter((p) => p.hint).map((p) => (
            <button
              key={p.label}
              type="button"
              role="option"
              aria-selected={value.trim() === p.patch[field]}
              tabIndex={-1}
              onMouseDown={(e) => { e.preventDefault(); apply(p.patch); setFocused(false); }}
              className="w-full rounded-md px-2 py-1 text-left hover:bg-accent"
              data-testid={`rx-preset-${field}-${p.label}`}
            >
              <span className="flex items-baseline gap-1.5">
                <span className="text-sm font-semibold tabular-nums tracking-wider">{p.label}</span>
                <span className="text-xs text-foreground/85">{p.name}</span>
              </span>
              <span className="block text-[11px] leading-tight text-muted-foreground">{p.hint}</span>
            </button>
          ))}
          {presets.some((p) => p.hint) && presets.some((p) => !p.hint) && <div className="my-0.5 w-full border-t border-border/50" aria-hidden="true" />}
          {presets.filter((p) => !p.hint).map((p) => (
            <button
              key={p.label}
              type="button"
              role="option"
              aria-selected={false}
              tabIndex={-1}
              // mousedown: aplica antes do blur fechar a lista.
              onMouseDown={(e) => { e.preventDefault(); apply(p.patch); setFocused(false); }}
              className="rounded-full border border-border/70 px-2 py-0.5 text-xs text-foreground/85 hover:border-primary/60 hover:text-primary tabular-nums"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </label>
  );
}

// ── Aeróbicos (um lugar só) ─────────────────────────────────────────────────

type Cardio = ProtocolPayload["cardio"][number];

export function CardioSection({
  cardio,
  workouts,
  weekDays,
  letterOf,
  onChange,
}: {
  cardio: Cardio[];
  workouts: Array<{ key?: string; focus?: string }>;
  weekDays: Record<string, string>;
  letterOf: (workoutKey: string) => string;
  onChange: (next: Cardio[]) => void;
}) {
  const patch = (i: number, p: Partial<Cardio>) => onChange(cardio.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const dayHint = (d: string) => {
    const wk = weekDays[d];
    if (wk === "REST") return "descanso";
    if (wk) return `Treino ${letterOf(wk)}`;
    return "sem treino";
  };
  const workoutKeys = new Set(workouts.map((w) => String(w.key ?? "")));
  return (
    <div className="mt-4 space-y-2" data-testid="cardio-section">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Aeróbicos</Label>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => onChange([...cardio, { type: "", duration: "", intensity: "", workoutKey: "", associationType: "workout", notes: "" }])}
          data-testid="cardio-add"
        >
          <Plus className="w-3 h-3 mr-1" /> Aeróbico
        </Button>
      </div>
      {cardio.length === 0 && (
        <p className="text-xs text-muted-foreground italic text-center py-3 border border-dashed border-border/40 rounded-lg">
          Nenhum aeróbico. Pode vincular a um treino ou a qualquer dia da semana, inclusive de descanso.
        </p>
      )}
      {cardio.map((c, ci) => {
        const link = cardioLinkValue(c);
        const orphan = c.associationType === "workout" && !!c.workoutKey && !workoutKeys.has(c.workoutKey);
        return (
          <Card key={ci} className="bg-card/60 border-border p-3 space-y-2" data-testid={`cardio-${ci}`}>
            <div className="grid grid-cols-[1fr_1.4fr_auto] gap-2 items-end">
              <div>
                <Label className="text-[11px] uppercase text-muted-foreground">Tipo</Label>
                <Select value={c.type || "Outro"} onValueChange={(v) => patch(ci, { type: v })}>
                  <SelectTrigger className="h-8 text-xs mt-1"><SelectValue placeholder="Tipo" /></SelectTrigger>
                  <SelectContent>{CARDIO_TYPES.map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[11px] uppercase text-muted-foreground">Vinculado a</Label>
                <Select value={orphan ? "none" : link} onValueChange={(v) => patch(ci, cardioFromLink(v))}>
                  <SelectTrigger className="h-8 text-xs mt-1" data-testid={`cardio-link-${ci}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">Sem vínculo (geral)</SelectItem>
                    {workouts.map((w) => {
                      const key = String(w.key ?? "");
                      return (
                        <SelectItem key={key} value={`w:${key}`} className="text-xs">
                          Treino {letterOf(key)}{w.focus ? ` · ${w.focus}` : ""}
                        </SelectItem>
                      );
                    })}
                    {DAY_KEYS.map((d) => (
                      <SelectItem key={d} value={`d:${d}`} className="text-xs">
                        {DAY_LABEL[d]} ({dayHint(d)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <button
                type="button"
                onClick={() => onChange(cardio.filter((_, j) => j !== ci))}
                className="text-muted-foreground hover:text-destructive p-1.5"
                aria-label="Excluir aeróbico"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {orphan && <p className="text-[11px] text-amber-600">O treino deste aeróbico foi excluído — escolha outro vínculo.</p>}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px] uppercase text-muted-foreground">Duração</Label>
                <Input value={c.duration} onChange={(e) => patch(ci, { duration: e.target.value })} placeholder="40 min" className="h-8 text-base md:text-sm mt-1" />
              </div>
              <div>
                <Label className="text-[11px] uppercase text-muted-foreground">Intensidade</Label>
                <Select value={c.intensity || "Moderada"} onValueChange={(v) => patch(ci, { intensity: v })}>
                  <SelectTrigger className="h-8 text-xs mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{["Leve", "Moderada", "Alta"].map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Input value={c.notes} onChange={(e) => patch(ci, { notes: e.target.value })} placeholder="Observações" className="h-8 text-base md:text-sm" />
          </Card>
        );
      })}
    </div>
  );
}

