/**
 * WorkoutsTab.tsx — aba "Treinos" do ProtocolBuilder.
 */
import { WorkoutDurationChip } from "./WorkoutDurationChip";
import React, { Fragment, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Plus, Trash2, ChevronDown, CheckCircle2, GripVertical,
  StretchHorizontal, Dumbbell, Library, CopyPlus, BookmarkCheck, Link2, Unlink2,
} from "lucide-react";
import { toast } from "sonner";
import { ExercisePickerInput } from "@/components/coach/ExercisePickerInput";
import { ExerciseNoteInput } from "./ExerciseNoteInput";
import { ExerciseDefaultsDialog } from "@/components/coach/ExerciseDefaultsDialog";
import { audioOnExerciseChange, noteOnExerciseChange, useExerciseNotes, withExerciseDefaults, type ExerciseIdentity } from "@/hooks/useExerciseNotes";
import { ExerciseSubstitutesPopover } from "@/components/coach/ExerciseSubstitutesPopover";
import { CoachExerciseLibraryDialog, type LibraryPickItem } from "@/components/coach/CoachExerciseLibraryDialog";
import { MobilityTemplateBar } from "@/components/coach/MobilityTemplateBar";

import WorkoutPeriodizationEditor from "../WorkoutPeriodizationEditor";
import { WeeklyVolumeDashboard } from "./WeeklyVolumeDashboard";
import { ProtocolPayload, makeEmptyExercise, isMobilityExercise, isLegacyMobilityExercise } from "@/lib/protocolSchema";
import { normalizeExerciseFlag, type ExerciseFlagScope } from "@/lib/exerciseFlags";
import { cadenceNote } from "@/lib/cadence";
import { CadenceNote } from "@/components/shared/CadenceInfo";
import { applyDayExercisesChange, buildExercisesWithLibraryAdditions } from "@/lib/workoutExerciseOps";
import { dropOntoForGroup, groupInfoAt, groupLabel, linkWithNext, newGroupId, unlinkGroup } from "@/lib/exerciseGroups";
import { duplicateWorkoutDay, nextWorkoutKey } from "@/lib/workoutDayOps";
import { normalizeCarb, cycleCarb, DAY_KEYS } from "@/lib/weekCycle";
import { useConfirm } from "@/components/ConfirmProvider";
import { WorkoutTemplateQuickPicker } from "@/components/coach/WorkoutTemplateQuickPicker";
import { makeInvertSetting, type InvertMode } from "@/lib/workoutInversion";
import { PeriodizationTemplateQuickPicker } from "@/components/coach/PeriodizationTemplateQuickPicker";
import { RX_FIELDS, exceptionValue, setExceptionAllWeeks, type RxField } from "@/lib/prescriptionResolve";
import { RX_EXAMPLE } from "@/lib/rxPresets";
import { CardioSection, ExerciseFlagPicker, ExerciseFlagPill, ExerciseMenu, InvertBadge, RxInput, WeekStripEditor, WorkoutMenu } from "./WorkoutsTabParts";
import { ModelsMenu } from "./ModelsMenu";

import {
  DndContext, DragOverlay, closestCenter, pointerWithin, PointerSensor, KeyboardSensor,
  useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragOverEvent,
} from "@dnd-kit/core";
import { moveDayExercise } from "@/lib/mobilityOrder";
import {
  SortableContext, sortableKeyboardCoordinates,
  useSortable, verticalListSortingStrategy, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

/**
 * Arrastar um exercício para cima do outro cria o bi-set: durante o arraste,
 * cada linha mostra à direita a área "Soltar aqui = bi-set". Fora dela, o
 * arraste continua só mudando a ordem.
 */
const LINK_PREFIX = "link:";
const MOB_ZONE_PREFIX = "mobzone:";
/**
 * Mobilidade e força ficam no mesmo arraste: com o ponteiro dentro da caixa da
 * Mobilidade, o alvo é uma linha de mobilidade (ou a própria caixa, se vazia ou
 * fechada); fora dela, uma linha de força.
 */
const biSetCollision: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  const link = within.find((c) => String(c.id).startsWith(LINK_PREFIX));
  if (link) return [link];
  const zone = within.find((c) => String(c.id).startsWith(MOB_ZONE_PREFIX));
  const rows = args.droppableContainers.filter((c) => !String(c.id).startsWith(LINK_PREFIX) && !String(c.id).startsWith(MOB_ZONE_PREFIX));
  const isMobRow = (c: (typeof rows)[number]) => !!c.data.current?.mobility;
  if (zone) {
    const mobRows = rows.filter(isMobRow);
    return mobRows.length ? closestCenter({ ...args, droppableContainers: mobRows }) : [zone];
  }
  return closestCenter({ ...args, droppableContainers: rows.filter((c) => !isMobRow(c)) });
};

function MobilityDropArea({ dayKey, highlight, className, children }: { dayKey: string; highlight: boolean; className?: string; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: `${MOB_ZONE_PREFIX}${dayKey}` });
  return (
    <div ref={setNodeRef} className={cn(className, "transition-shadow", highlight && "ring-2 ring-sky-500/60 bg-sky-500/10")} data-testid="mobility-drop-area">
      {children}
    </div>
  );
}

function BiSetDropZone({ rowId, full }: { rowId: string; full: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${LINK_PREFIX}${rowId}` });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "absolute inset-y-0 right-0 z-10 w-1/2 md:w-[40%] flex items-center justify-center gap-1.5 rounded-md border-2 border-dashed text-[11px] font-semibold transition-colors pointer-events-auto",
        full ? "border-border/50 bg-background/95 text-muted-foreground" : isOver ? "border-primary bg-[hsl(var(--background))] text-primary ring-2 ring-primary/30" : "border-primary/40 bg-background/95 text-primary/80",
      )}
      data-testid="biset-drop-zone"
    >
      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
      {full ? "Bi-set cheio (4)" : isOver ? "Solte para juntar em bi-set" : "Soltar aqui = bi-set"}
    </div>
  );
}

function SortableExerciseRow({
  id, className, children, mobility = false,
}: { id: string; className?: string; mobility?: boolean; children: (handle: { attributes: any; listeners: any; isDragging: boolean }) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, data: { mobility } });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative",
    zIndex: isDragging ? 20 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style} className={className}>
      {children({ attributes, listeners, isDragging })}
    </div>
  );
}

/**
 * `variant="busyWeek"`: mesmo editor, usado na Semana Corrida — com a mesma
 * faixa da semana (dias + carbo), só sem aeróbicos e sem o atalho da
 * biblioteca de protocolos.
 *
 * Limpeza de 20/11/2026 (auditoria aprovada): dias só na faixa da semana,
 * ações em menus ⋯, um botão "Modelos", aeróbicos num lugar só, campos com
 * rótulo no celular e a regra única da periodização (prescriptionResolve).
 */
/**
 * Botão "Modelos" do Treino: aplicar/salvar treino e periodização + biblioteca.
 * No protocolo ele fica na linha do "Treino atual | Semana corrida" (canto
 * direito, como nas outras abas); na Semana corrida, dentro do editor.
 */
export function WorkoutModelsMenu({
  payload, setPayload, coachId, onOpenLibrary,
}: {
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  coachId: string | null;
  onOpenLibrary?: () => void;
}) {
  const [defaultsOpen, setDefaultsOpen] = useState(false);
  return (
    <>
      <ModelsMenu
        sections={[
          { title: "Treino", content: <WorkoutTemplateQuickPicker payload={payload} setPayload={setPayload} coachId={coachId} /> },
          { title: "Periodização", content: <PeriodizationTemplateQuickPicker payload={payload} setPayload={setPayload} coachId={coachId} /> },
          {
            title: "Exercícios",
            content: (close) => (
              <button
                type="button"
                onClick={() => { close(); setDefaultsOpen(true); }}
                className="w-full flex items-center gap-1.5 rounded-md border border-border/60 px-2 py-1.5 text-xs hover:bg-muted"
                data-testid="open-exercise-defaults"
              >
                <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" /> Minhas observações e áudios padrão
              </button>
            ),
          },
        ]}
        onOpenLibrary={onOpenLibrary}
      />
      {defaultsOpen && <ExerciseDefaultsDialog open={defaultsOpen} onOpenChange={setDefaultsOpen} coachId={coachId} />}
    </>
  );
}

/** Sinalização válida do exercício (ou undefined) e a escolha explícita de séries (ou undefined). */
const flagOf = (ex: unknown) => normalizeExerciseFlag((ex as { flag?: unknown } | null)?.flag);
const scopeOf = (ex: unknown): ExerciseFlagScope | undefined => {
  const v = (ex as { flagScope?: unknown } | null)?.flagScope;
  return v === "last" || v === "all" ? v : undefined;
};

export function WorkoutsTab({
  payload, setPayload, coachId, onOpenTemplateLibrary, variant = "protocol", hideModelsMenu = false, onOpenMacros, sessionLimitMin,
}: {
  /** Tempo máximo por treino informado pelo aluno (anamnese), para o aviso de tempo. */
  sessionLimitMin?: number | null;
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  coachId: string | null;
  onOpenTemplateLibrary?: () => void;
  variant?: "protocol" | "busyWeek";
  /** O protocolo desenha o "Modelos" na linha de cima (mesmo canto das outras abas). */
  hideModelsMenu?: boolean;
  /** Atalho da faixa da semana para ligar o ciclo de carbo em Macros. */
  onOpenMacros?: () => void;
}) {
  const isBusy = variant === "busyWeek";
  useEffect(() => {
    const needs = payload.workouts.some((d) => d.exercises.some((e: any) => !e.__id));
    if (!needs) return;
    const gen = () =>
      (typeof crypto !== "undefined" && crypto.randomUUID)
        ? crypto.randomUUID()
        : `ex_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    const nextWorkouts = payload.workouts.map((d) => ({
      ...d,
      exercises: d.exercises.map((e: any) => (e.__id ? e : { ...e, __id: gen() })),
    }));
    setPayload({ ...payload, workouts: nextWorkouts });
  }, []);

  const confirm = useConfirm();
  // setPayload não aceita função: várias alterações no mesmo clique (ex.: escolher o
  // exercício + memória de prescrição + obs padrão) partem sempre do último payload,
  // senão a última apaga as anteriores.
  const latest = useRef(payload);
  latest.current = payload;
  const commitPayload = (next: ProtocolPayload) => { latest.current = next; setPayload(next); };
  const updDay = (idx: number, patch: Partial<ProtocolPayload["workouts"][number]>) => { const cur = latest.current; const n = [...cur.workouts]; n[idx] = { ...n[idx], ...patch }; commitPayload({ ...cur, workouts: n }); };
  const updEx = (di: number, ei: number, patch: any) => { const cur = latest.current; const n = [...cur.workouts]; const exs = [...n[di].exercises]; exs[ei] = { ...exs[ei], ...patch }; n[di] = { ...n[di], exercises: exs }; commitPayload({ ...cur, workouts: n }); };
  // Observação padrão por exercício: acompanha o exercício escolhido/digitado na linha.
  const { data: savedNotes } = useExerciseNotes(coachId ?? null);
  const syncNote = (di: number, ei: number, next: ExerciseIdentity, prev: ExerciseIdentity | null) => {
    const row = latest.current.workouts[di]?.exercises[ei];
    if (!row) return;
    const notes = noteOnExerciseChange(savedNotes, row.notes, prev, next);
    const audio = audioOnExerciseChange(savedNotes, (row as { audioPath?: string }).audioPath, prev, next);
    const patch: { notes?: string; audioPath?: string | undefined } = {};
    if (notes !== null) patch.notes = notes;
    if (audio !== null) patch.audioPath = audio || undefined;
    if (Object.keys(patch).length) updEx(di, ei, patch);
  };
  // Bi-set: junta com o próximo de força / desfaz / cria dois exercícios já ligados.
  const linkNext = (di: number, si: number) =>
    setPayload(applyDayExercisesChange(payload, di, linkWithNext(payload.workouts[di].exercises, si)));
  const unlink = (di: number, groupId: string) =>
    setPayload(applyDayExercisesChange(payload, di, unlinkGroup(payload.workouts[di].exercises, groupId)));
  const addBiset = (di: number) => {
    const gid = newGroupId();
    const pair = [{ ...makeEmptyExercise(), groupId: gid }, { ...makeEmptyExercise(), groupId: gid }];
    setPayload(applyDayExercisesChange(payload, di, buildExercisesWithLibraryAdditions(payload.workouts[di].exercises, pair)));
  };
  const removeExerciseAt = (di: number, ei: number) => {
    const nextExercises = payload.workouts[di].exercises.filter((_, i) => i !== ei);
    setPayload(applyDayExercisesChange(payload, di, nextExercises));
  };
  const swapStrength = (
    di: number,
    strengthList: Array<{ ex: any; ei: number }>,
    si: number,
    direction: "up" | "down",
  ) => {
    const targetSi = direction === "up" ? si - 1 : si + 1;
    if (targetSi < 0 || targetSi >= strengthList.length) return;
    const a = strengthList[si].ei;
    const b = strengthList[targetSi].ei;
    const exs = [...payload.workouts[di].exercises];
    [exs[a], exs[b]] = [exs[b], exs[a]];
    setPayload(applyDayExercisesChange(payload, di, exs));
  };

  const [libraryDayIndex, setLibraryDayIndex] = useState<number | null>(null);
  const insertFromLibrary = (di: number, items: LibraryPickItem[]) => {
    const additions = items.map((item) => withExerciseDefaults({
      ...makeEmptyExercise(),
      name: item.displayName,
      gifKey: item.key,
    }, savedNotes));
    const nextExercises = buildExercisesWithLibraryAdditions(payload.workouts[di].exercises as any, additions);
    setPayload(applyDayExercisesChange(payload, di, nextExercises));
  };

  const replicateBaseConfig = async (di: number, strengthList: Array<{ ex: any; ei: number }>) => {
    if (strengthList.length < 2) return;
    const [{ ex: source, ei: sourceEi }, ...rest] = strengthList;
    if (!(await confirm({
      title: "Replicar configuração",
      description: `Copiar séries, reps, cadência e descanso de "${source.name || "exercício 1"}" para os outros ${rest.length} exercício(s) de força deste treino?`,
      confirmLabel: "Replicar",
    }))) return;
    const fields = {
      sets: source.sets ?? "",
      reps: source.reps ?? "",
      rest: source.rest ?? "",
      cadence: source.cadence ?? "",
    };
    const targetEis = new Set(rest.map((r) => r.ei));
    const nextExercises = payload.workouts[di].exercises.map((exercise, i) =>
      i === sourceEi || !targetEis.has(i) ? exercise : { ...exercise, ...fields }
    );
    setPayload(applyDayExercisesChange(payload, di, nextExercises));
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const splitExercises = (day: ProtocolPayload["workouts"][number]) => {
    const strength: Array<{ ex: any; ei: number }> = [];
    const mobility: Array<{ ex: any; ei: number }> = [];
    (day.exercises as any[]).forEach((ex, ei) => {
      (isMobilityExercise(ex) ? mobility : strength).push({ ex, ei });
    });
    return { strength, mobility };
  };

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const rowIdOf = (dayKey: string) => (ex: { __id?: string }, ei: number) => ex.__id ?? `${dayKey}-${ei}`;
  const handleDragEnd = (di: number, event: DragEndEvent) => {
    setDraggingId(null);
    setDragOverId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const day = payload.workouts[di];
    const exs = day.exercises as any[];
    const { strength, mobility } = splitExercises(day);
    const idOf = rowIdOf(day.key);
    const mobIds = mobility.map(({ ex, ei }) => idOf(ex, ei));
    const overId = String(over.id);
    const activeMob = mobIds.includes(String(active.id));
    const overMob = overId.startsWith(MOB_ZONE_PREFIX) || mobIds.includes(overId);
    if (!overId.startsWith(LINK_PREFIX) && (activeMob !== overMob || (activeMob && overId.startsWith(MOB_ZONE_PREFIX)))) {
      // Força ↔ Mobilidade: muda o tipo e entra onde foi solto.
      const a = active.rect.current.translated;
      const after = !!a && a.top + a.height / 2 > over.rect.top + over.rect.height / 2;
      const next = moveDayExercise(exs, idOf, String(active.id),
        overId.startsWith(MOB_ZONE_PREFIX) ? { kind: "mobility-zone" } : { kind: "row", id: overId, after });
      if (next) {
        setPayload(applyDayExercisesChange(payload, di, next));
        if (!activeMob) setMobOpen((s) => ({ ...s, [di]: true }));
      }
      return;
    }
    if (activeMob) {
      const from = mobIds.indexOf(String(active.id));
      const to = mobIds.indexOf(overId);
      if (from < 0 || to < 0) return;
      const reordered = arrayMove(mobility.map((m) => m.ex), from, to);
      const nextExs = [...exs];
      mobility.forEach(({ ei }, k) => { nextExs[ei] = reordered[k]; });
      setPayload(applyDayExercisesChange(payload, di, nextExs));
      return;
    }
    const ids = strength.map(({ ex, ei }) => idOf(ex, ei));
    if (String(over.id).startsWith(LINK_PREFIX)) {
      // Soltou em cima de outro exercício: vira bi-set.
      const from = ids.indexOf(String(active.id));
      const onto = ids.indexOf(String(over.id).slice(LINK_PREFIX.length));
      const linked = from >= 0 && onto >= 0 ? dropOntoForGroup(strength.map((s) => s.ex), from, onto) : null;
      if (!linked) return;
      const nextExs = [...exs];
      strength.forEach(({ ei }, k) => { nextExs[ei] = linked[k]; });
      setPayload(applyDayExercisesChange(payload, di, nextExs));
      return;
    }
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(strength.map((s) => s.ex), oldIndex, newIndex);
    const nextExs = [...exs];
    strength.forEach(({ ei }, k) => { nextExs[ei] = reordered[k]; });
    setPayload(applyDayExercisesChange(payload, di, nextExs));
  };

  const moveDay = (di: number, direction: "up" | "down") => {
    const n = [...payload.workouts];
    const targetIdx = direction === "up" ? di - 1 : di + 1;
    if (targetIdx < 0 || targetIdx >= n.length) return;
    [n[di], n[targetIdx]] = [n[targetIdx], n[di]];
    setPayload({ ...payload, workouts: n });
  };

  /** Acrescenta um bloco de treino no fim, preservando todo o resto do rascunho. */
  const addDay = () => {
    setPayload({
      ...payload,
      workouts: [...payload.workouts, { key: nextWorkoutKey(payload.workouts), focus: "", exercises: [makeEmptyExercise()] }],
    } as ProtocolPayload);
  };

  /** Duplica um treino (exercícios, overrides de periodização e aeróbicos dele) no fim da lista. */
  const [scrollToKey, setScrollToKey] = useState<string | null>(null);
  useEffect(() => {
    if (!scrollToKey) return;
    document.getElementById(`workout-day-${scrollToKey}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollToKey(null);
  }, [scrollToKey, payload.workouts]);

  const duplicateDay = (di: number) => {
    const result = duplicateWorkoutDay(payload, di);
    if (!result) return;
    setPayload(result.payload);
    setScrollToKey(result.newKey);
    toast.success(`Treino ${positionLetter(di)} duplicado como Treino ${positionLetter(result.newIndex)}.${isBusy ? "" : " Vincule os dias da semana dele."}`);
  };

  /** Remove um bloco de treino + vínculos de dia da semana + overrides da periodização. */
  const removeDay = async (di: number) => {
    const day = payload.workouts[di];
    if (!(await confirm({
      title: `Excluir Treino ${positionLetter(di)}?`,
      description: `Os exercícios deste bloco serão removidos. Os demais treinos permanecem intactos.`,
      confirmLabel: "Excluir",
      destructive: true,
    }))) return;

    const nextWeekDays: Record<string, string> = {};
    for (const [wd, wk] of Object.entries(weekDays)) if (wk !== day.key) nextWeekDays[wd] = wk;

    const per: any = payload.periodization;
    let nextPer = per;
    if (per?.overrides) {
      const ov: Record<string, any> = {};
      for (const [weekIdx, byEx] of Object.entries(per.overrides as Record<string, Record<string, any>>)) {
        const kept: Record<string, any> = {};
        for (const [exKey, val] of Object.entries(byEx ?? {})) {
          if (!exKey.startsWith(`${day.key}_`)) kept[exKey] = val;
        }
        ov[weekIdx] = kept;
      }
      nextPer = { ...per, overrides: ov };
    }

    setPayload({
      ...payload,
      workouts: payload.workouts.filter((_, i) => i !== di),
      weekDays: nextWeekDays,
      ...(nextPer ? { periodization: nextPer } : {}),
    } as any);
  };

  const periodOn = !!payload.periodization?.enabled;
  const [mobOpen, setMobOpen] = useState<Record<number, boolean>>({});
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const toggleCollapsed = (key: string) =>
    setCollapsedDays((s) => ({ ...s, [key]: !s[key] }));


  const weekDays: Record<string, string> = (payload as any).weekDays ?? {};
  const ABBR: Record<string, string> = { seg: "Seg", ter: "Ter", qua: "Qua", qui: "Qui", sex: "Sex", sab: "Sáb", dom: "Dom" };
  const today = (["dom","seg","ter","qua","qui","sex","sab"] as const)[new Date().getDay()];

  /** Faixa da semana: "" limpa o dia, "REST" = descanso, senão a chave do treino. */
  const setDay = (weekdayKey: string, value: string) => {
    const next: Record<string, string> = { ...weekDays };
    if (!value) delete next[weekdayKey];
    else next[weekdayKey] = value;
    setPayload({ ...payload, weekDays: next } as any);
  };

  const cyclePillCarb = (k: string) => {
    const cur = normalizeCarb((payload.carbCycle as any)?.[k]);
    setPayload({
      ...payload,
      carbCycle: { ...(payload.carbCycle ?? {}), [k]: cycleCarb(cur) } as any,
    });
  };

  const positionLetter = (i: number) => String.fromCharCode(65 + i);

  const workoutKeyToLetter: Record<string, string> = {};
  payload.workouts.forEach((w, i) => { workoutKeyToLetter[w.key] = positionLetter(i); });
  const displayLetter = (workoutKey: string) => workoutKeyToLetter[workoutKey] ?? workoutKey;

  const restDays = DAY_KEYS.filter((k) => weekDays[k] === "REST");
  /** "4 a 5 séries" → "4–5": cabe no campo estreito (o valor inteiro está na periodização). */
  const compactWeekValue = (v: string) =>
    String(v ?? "").replace(/\s*(séries|série|reps|rep|repetições)\b/gi, "").replace(/\s+a\s+/gi, "–").trim();
  const perWeeks = payload.periodization?.weeks ?? [];
  /** Valores das semanas para um campo: "4 · 4 · 3 · 3", ou só "4" quando todas são iguais. */
  const weekSeq = (field: RxField) => {
    const vals = perWeeks.map((w) => compactWeekValue((w as Record<string, string>)?.[field] ?? "") || "–");
    if (!vals.length) return "";
    return vals.every((v) => v === vals[0]) ? vals[0] : vals.join(" · ");
  };

  /** Valor e marca de cada campo de prescrição (regra única: src/lib/prescriptionResolve.ts). */
  const rxView = (day: ProtocolPayload["workouts"][number], ex: { __id?: string } & Partial<Record<RxField, string>>, ei: number, field: RxField) => {
    if (!periodOn) {
      return { value: ex[field] ?? "", placeholder: RX_EXAMPLE[field], exception: false, mixed: false, weekHint: "" };
    }
    const exc = exceptionValue(payload.periodization as never, day.key, ei, ex.__id, field);
    // Antes: "S1 4" num campo estreito virava "S14". Agora o campo mostra só um exemplo
    // limpo ("4", "10-12", "2120", "60s"); vazio segue a periodização (valores na dica).
    return {
      value: exc.value,
      placeholder: RX_EXAMPLE[field],
      exception: !!exc.value,
      mixed: exc.mixed,
      weekHint: weekSeq(field),
    };
  };
  /** Vários campos de uma vez (atalho "4×10-12" ou "4x10-12" digitado). */
  const setRxMany = (di: number, ei: number, patch: Partial<Record<RxField, string>>) => {
    if (!periodOn) { updEx(di, ei, patch); return; }
    const day = payload.workouts[di];
    const ex = day.exercises[ei] as { __id?: string };
    let per = payload.periodization as never;
    for (const [field, value] of Object.entries(patch)) {
      per = setExceptionAllWeeks(per, day.key, ei, ex.__id, field as RxField, value ?? "") as never;
    }
    setPayload({ ...payload, periodization: per });
  };
  const setRx = (di: number, ei: number, field: RxField, value: string) => {
    if (!periodOn) { updEx(di, ei, { [field]: value }); return; }
    const day = payload.workouts[di];
    const ex = day.exercises[ei] as { __id?: string };
    setPayload({
      ...payload,
      periodization: setExceptionAllWeeks(payload.periodization as never, day.key, ei, ex.__id, field, value) as never,
    });
  };

  const [altOpen, setAltOpen] = useState<string | null>(null);
  const [obsOpen, setObsOpen] = useState<Record<string, boolean>>({});
  // Janelinha da sinalização do exercício: id da linha aberta (uma por vez).
  const [flagOpen, setFlagOpen] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      {!hideModelsMenu && (
        <div className="flex items-center justify-end gap-2 flex-wrap">
          <WorkoutModelsMenu payload={payload} setPayload={setPayload} coachId={coachId} onOpenLibrary={!isBusy ? onOpenTemplateLibrary : undefined} />
        </div>
      )}

      <WeekStripEditor
        workouts={payload.workouts}
        weekDays={weekDays}
        carbCycle={(payload.carbCycle ?? {}) as Record<string, unknown>}
        today={today}
        letterOf={displayLetter}
        onSetDay={setDay}
        onCycleCarb={cyclePillCarb}
        // Semana corrida: o carbo por dia continua sempre visível (pedido de 20/11).
        showCarb={isBusy || !!payload.setup?.carbCycle}
        onOpenMacros={!isBusy ? onOpenMacros : undefined}
      />

      <WorkoutPeriodizationEditor payload={payload} setPayload={setPayload} coachId={coachId} />

      <WeeklyVolumeDashboard workouts={payload.workouts} weekDays={weekDays} periodization={payload.periodization} />

      {periodOn && payload.workouts.length > 0 && (
        <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-[11px] text-foreground/80" data-testid="periodization-rule-note">
          Periodização ligada: campo vazio segue a semana da periodização. Digitar num exercício vale só para ele, nas 4
          semanas (borda dourada).
        </p>
      )}

      {payload.workouts.map((day, di) => {
      const { strength: strengthList, mobility: mobilityList } = splitExercises(day);
      const isCollapsed = !!collapsedDays[day.key];
      const linkedDays = DAY_KEYS.filter((k) => weekDays[k] === day.key).map((k) => ABBR[k]);
      const invertMode = (day.invert?.mode ?? "off") as InvertMode;
      return (
        <Card key={day.key} id={`workout-day-${day.key}`} className="bg-card/60 border-border p-3 sm:p-4 scroll-mt-20" data-testid={`workout-card-${day.key}`}>

          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-black text-base shrink-0">{positionLetter(di)}</div>
            <div className="flex-1 min-w-0">
              <Input
                value={day.focus}
                onChange={(e) => updDay(di, { focus: e.target.value })}
                placeholder="Nome do treino (ex: Inferiores · glúteo)"
                className="h-9 text-base font-bold w-full border-0 bg-transparent focus-visible:ring-1 focus-visible:ring-primary/40 px-2"
              />
              <p className="px-2 text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap" data-testid={`workout-days-${day.key}`}>
                {linkedDays.length ? linkedDays.join(" · ") : "Sem dia na semana"}
                <InvertBadge mode={invertMode} />
                <WorkoutDurationChip
                  day={day as never}
                  periodization={payload.periodization as never}
                  cardio={(payload.cardio ?? []) as never}
                  sessionLimitMin={sessionLimitMin}
                />
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleCollapsed(day.key)}
              className="text-muted-foreground hover:text-primary p-1.5 shrink-0"
              title={isCollapsed ? "Expandir treino" : "Minimizar treino"}
              aria-label={isCollapsed ? "Expandir treino" : "Minimizar treino"}
            >
              <ChevronDown className={cn("w-4 h-4 transition-transform", isCollapsed && "-rotate-90")} />
            </button>
            <WorkoutMenu
              letter={positionLetter(di)}
              invertMode={invertMode}
              canMoveUp={di > 0}
              canMoveDown={di < payload.workouts.length - 1}
              onInvert={(m) => updDay(di, { invert: makeInvertSetting(m) })}
              onInvertAll={() => {
                const setting = day.invert?.mode && day.invert.mode !== "off" ? makeInvertSetting(day.invert.mode) : undefined;
                setPayload({ ...payload, workouts: payload.workouts.map((w) => ({ ...w, invert: setting })) });
                toast.success("Regra de inverter aplicada em todos os treinos.");
              }}
              onDuplicate={() => duplicateDay(di)}
              onMove={(dir) => moveDay(di, dir)}
              onDelete={() => removeDay(di)}
            />
          </div>

          {isCollapsed && (
            <p className="text-[11px] text-muted-foreground -mt-1">
              {strengthList.length} exercício(s) · {mobilityList.length} mobilidade — minimizado
            </p>
          )}

          {!isCollapsed && (<>
          <div className="space-y-2">
            <DndContext
              sensors={sensors}
              collisionDetection={biSetCollision}
              onDragStart={(e) => setDraggingId(String(e.active.id))}
              onDragOver={(e: DragOverEvent) => setDragOverId(e.over ? String(e.over.id) : null)}
              onDragCancel={() => { setDraggingId(null); setDragOverId(null); }}
              onDragEnd={(e) => handleDragEnd(di, e)}
            >
            {/* ── Mobilidade / Alongamento ── */}
            {(() => {
              const mobIds = mobilityList.map(({ ex, ei }) => rowIdOf(day.key)(ex, ei));
              const draggingStrength = !!draggingId && strengthList.some(({ ex, ei }) => rowIdOf(day.key)(ex, ei) === draggingId);
              const overMobility = !!dragOverId && (dragOverId === `${MOB_ZONE_PREFIX}${day.key}` || mobIds.includes(dragOverId));
              if (!mobilityList.length) {
                return draggingStrength ? (
                  <MobilityDropArea
                    dayKey={day.key}
                    highlight={overMobility}
                    className="mb-3 rounded-lg border-2 border-dashed border-sky-500/50 bg-sky-500/5 p-3 text-center text-xs font-semibold text-sky-500"
                  >
                    <StretchHorizontal className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />
                    Solte aqui para virar mobilidade
                  </MobilityDropArea>
                ) : null;
              }
              return (
              <MobilityDropArea dayKey={day.key} highlight={draggingStrength && overMobility} className="mb-3 rounded-lg border border-dashed border-sky-500/40 bg-sky-500/5 p-2 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMobOpen((s) => ({ ...s, [di]: s[di] === false ? true : false }))}
                    className="flex items-center gap-1.5 text-xs font-bold text-sky-500 whitespace-nowrap"
                  >
                    <StretchHorizontal className="w-3.5 h-3.5" /> Mobilidade pré-treino
                    <span className="text-[11px] font-normal text-muted-foreground">({mobilityList.length})</span>
                    <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", mobOpen[di] === false && "-rotate-90")} />
                  </button>
                  <div className="ml-auto">
                    <MobilityTemplateBar
                      coachId={coachId}
                      currentMobility={mobilityList.map(({ ex }) => ex)}
                      onApply={(exercises) => {
                        const additions = exercises.map((exercise) => {
                          const withId = exercise.__id ? exercise : { ...exercise, __id: makeEmptyExercise().__id };
                          return withExerciseDefaults(withId as typeof withId & ExerciseIdentity, savedNotes);
                        });
                        setPayload(applyDayExercisesChange(payload, di, [...day.exercises, ...additions]));
                        setMobOpen((s) => ({ ...s, [di]: true }));
                      }}
                    />
                  </div>
                </div>

                {draggingStrength && (
                  <p className="text-[11px] font-semibold text-sky-500" aria-live="polite">
                    {overMobility ? "Solte para mover para a mobilidade" : "Arraste até aqui para virar mobilidade"}
                  </p>
                )}
                <SortableContext items={mobIds} strategy={verticalListSortingStrategy}>
                {mobOpen[di] !== false && mobilityList.map(({ ex, ei }) => (
                  <SortableExerciseRow key={rowIdOf(day.key)(ex, ei)} id={rowIdOf(day.key)(ex, ei)} mobility className="flex items-start md:items-center gap-1 rounded-lg border border-sky-500/20 bg-background/40 p-2">
                  {({ attributes, listeners }) => (<>
                  <button
                    type="button"
                    {...attributes}
                    {...listeners}
                    className="text-muted-foreground hover:text-sky-500 p-0.5 cursor-grab active:cursor-grabbing touch-none self-center"
                    title="Arrastar para reordenar (solte entre os de força para virar exercício de força)"
                    aria-label="Arrastar mobilidade"
                    data-testid="mobility-drag-handle"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <div className="flex-1 min-w-0 grid grid-cols-2 md:grid-cols-[1.8fr_0.8fr_0.8fr_1.4fr_auto] gap-2 items-end md:items-center">
                    <div className="col-span-2 md:col-span-1 min-w-0">
                      <ExercisePickerInput
                        value={ex.name}
                        gifKey={(ex as any).gifKey}
                        onChange={(patch) => updEx(di, ei, patch)}
                        onCommit={(next, prev) => syncNote(di, ei, next, prev)}
                        placeholder="Ex: Mobilidade de quadril"
                      />
                    </div>
                    <label className="block"><span className="md:hidden block text-[11px] uppercase text-muted-foreground mb-0.5">Séries</span>
                      <Input value={ex.sets ?? ""} onChange={(e) => updEx(di, ei, { sets: e.target.value })} placeholder="Ex: 2" className="h-8 text-base md:text-sm" aria-label="Séries" /></label>
                    <label className="block"><span className="md:hidden block text-[11px] uppercase text-muted-foreground mb-0.5">Tempo/Reps</span>
                      <Input value={ex.reps ?? ""} onChange={(e) => updEx(di, ei, { reps: e.target.value })} placeholder="Ex: 30s" className="h-8 text-base md:text-sm" aria-label="Tempo ou repetições" /></label>
                    <ExerciseNoteInput
                      coachId={coachId ?? null}
                      exercise={{ name: ex.name, gifKey: (ex as { gifKey?: string }).gifKey }}
                      value={ex.notes ?? ""}
                      onChange={(v) => updEx(di, ei, { notes: v })}
                      audioPath={(ex as { audioPath?: string }).audioPath}
                      onAudioChange={(p) => updEx(di, ei, { audioPath: p ?? undefined })}
                      className="col-span-2 md:col-span-1"
                    />
                    <div className="flex items-center gap-0.5 justify-self-end col-span-2 md:col-span-1">
                      {isLegacyMobilityExercise(ex) && (
                        <button
                          type="button"
                          onClick={() => updEx(di, ei, { is_mobility: true })}
                          className="text-sky-500 hover:text-sky-400 p-1.5"
                          title="Corrigir: marcar como mobilidade permanentemente"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updEx(di, ei, { is_mobility: false })}
                        className="text-muted-foreground hover:text-foreground p-1.5"
                        title="Não é mobilidade — mover para o treino de força"
                      >
                        <Dumbbell className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeExerciseAt(di, ei)}
                        className="text-muted-foreground hover:text-destructive p-1.5"
                        title="Remover mobilidade"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  </>)}
                  </SortableExerciseRow>
                ))}
                </SortableContext>
              </MobilityDropArea>
              );
            })()}

            {/* ── Força ── */}
            {strengthList.length > 0 && (
              <div className="hidden md:grid gap-2 px-1 pb-1 grid-cols-[auto_1.8fr_0.7fr_0.6fr_0.6fr_0.6fr_1fr_auto]">
                <span className="w-5"></span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Exercício</span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Séries</span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Reps</span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground cursor-help flex items-center gap-1" title="Os 4 números: descer · parar embaixo · subir · parar em cima (0 = sem pausa). Ex.: 2010 = 2 s descendo, sem pausa embaixo, 1 s subindo, sem pausa em cima.">Cadência ⓘ</span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Descanso</span>
                <span className="text-[11px] uppercase font-bold tracking-wider text-muted-foreground">Obs</span>
                <span className="w-8"></span>
              </div>
            )}

              <SortableContext
                items={strengthList.map(({ ex, ei }) => (ex as any).__id ?? `${day.key}-${ei}`)}
                strategy={verticalListSortingStrategy}
              >
            {strengthList.map(({ ex, ei }, si) => {
              const rowId = (ex as any).__id ?? `${day.key}-${ei}`;
              const subs = ((ex as any).allowed_substitutes ?? []) as string[];
              const showObs = !!ex.notes || !!(ex as { audioPath?: string }).audioPath || !!obsOpen[rowId];
              const strengthExs = strengthList.map((s) => s.ex as { groupId?: string });
              const group = groupInfoAt(strengthExs, si);
              const nextGroup = groupInfoAt(strengthExs, si + 1);
              // Dá para juntar com o próximo se existir e se não for já do mesmo grupo (até 4).
              const canLinkNext = si < strengthList.length - 1
                && !(group && nextGroup && group.groupId === nextGroup.groupId)
                && (group?.size ?? 1) + (nextGroup?.size ?? 1) <= 4;
              return (
              <Fragment key={rowId}>
              {group?.pos === 0 && (
                <div className="flex items-center gap-2 rounded-t-lg border border-b-0 border-primary/40 bg-primary/10 px-2 py-1 md:mt-1" data-testid="biset-header">
                  <Link2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary">{groupLabel(group.size)}</span>
                  <span className="text-[11px] text-muted-foreground truncate">em sequência · descanso do 1º = entre eles (vazio = direto) · do último = para recomeçar</span>
                  <button
                    type="button"
                    onClick={() => unlink(di, group.groupId)}
                    className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground shrink-0"
                    data-testid="biset-unlink"
                  >
                    <Unlink2 className="w-3 h-3" aria-hidden="true" /> Separar
                  </button>
                </div>
              )}
              <SortableExerciseRow
                id={rowId}
                className={cn(
                  "rounded-lg md:rounded-none border md:border-0 border-border/40 p-2 md:p-0 grid grid-cols-[auto_1fr_auto] gap-x-1.5 gap-y-1.5 items-center md:grid-cols-[auto_1.8fr_0.7fr_0.6fr_0.6fr_0.6fr_1fr_auto]",
                  group && "rounded-none border-x border-primary/40 md:border-x md:px-1.5 md:py-1 bg-primary/[0.03]",
                  group && group.pos === group.size - 1 && "rounded-b-lg border-b md:border-b md:mb-1",
                )}
              >
              {({ attributes, listeners }) => (<>
                {draggingId && draggingId !== rowId && strengthList.some((s) => rowIdOf(day.key)(s.ex, s.ei) === draggingId) && <BiSetDropZone rowId={rowId} full={!!group && group.size >= 4} />}
                <button
                  type="button"
                  {...attributes}
                  {...listeners}
                  className="text-muted-foreground hover:text-primary p-0.5 cursor-grab active:cursor-grabbing touch-none self-center"
                  title="Arrastar para reordenar"
                  aria-label="Arrastar exercício"
                >
                  <GripVertical className="w-4 h-4" />
                </button>
                <div className="relative min-w-0 flex items-center gap-1">
                  <ExerciseFlagPicker
                    open={flagOpen === rowId}
                    onOpenChange={(v) => setFlagOpen(v ? rowId : null)}
                    flag={flagOf(ex)}
                    scope={scopeOf(ex)}
                    onChange={(patch) => updEx(di, ei, patch)}
                  />
                  <div className="min-w-0 flex-1">
                    <ExercisePickerInput
                      value={ex.name}
                      gifKey={(ex as any).gifKey}
                      onChange={(patch) => updEx(di, ei, patch)}
                      onCommit={(next, prev) => syncNote(di, ei, next, prev)}
                      placeholder="Ex: Supino reto"
                      coachId={coachId}
                      onPrescriptionRestore={periodOn ? undefined : (rx) => {
                        // Memória de prescrição: preenche só o que está vazio.
                        const patch: Record<string, string> = {};
                        for (const k of RX_FIELDS) if (!String(ex[k] ?? "").trim() && rx[k]) patch[k] = String(rx[k]);
                        if (Object.keys(patch).length) updEx(di, ei, patch);
                      }}
                      beforeName={
                        <ExerciseSubstitutesPopover
                          coachId={coachId}
                          exerciseName={ex.name}
                          gifKey={(ex as any).gifKey}
                          value={subs}
                          onChange={(next, notes) => updEx(di, ei, { allowed_substitutes: next, ...(notes ? { substitute_notes: notes } : {}) })}
                          notes={(ex as { substitute_notes?: Record<string, string> }).substitute_notes}
                          onNotesChange={(notes) => updEx(di, ei, { substitute_notes: notes })}
                          open={altOpen === rowId}
                          onOpenChange={(v) => setAltOpen(v ? rowId : null)}
                        />
                      }
                    />
                  </div>
                </div>
                <div className="md:hidden justify-self-end">
                  <ExerciseMenu
                    name={ex.name}
                    substitutesCount={subs.length}
                    canMoveUp={si > 0}
                    canMoveDown={si < strengthList.length - 1}
                    onAlternatives={() => setTimeout(() => setAltOpen(rowId), 0)}
                    onToMobility={() => { updEx(di, ei, { is_mobility: true, groupId: undefined, flag: undefined, flagScope: undefined }); setMobOpen((s) => ({ ...s, [di]: true })); }}
                    onMove={(dir) => swapStrength(di, strengthList, si, dir)}
                    onDelete={() => removeExerciseAt(di, ei)}
                    onLinkNext={canLinkNext ? () => linkNext(di, si) : undefined}
                    onUnlink={group ? () => unlink(di, group.groupId) : undefined}
                    flag={flagOf(ex)}
                    onFlag={() => setTimeout(() => setFlagOpen(rowId), 0)}
                  />
                </div>

                <div className="col-span-3 md:col-span-4 grid grid-cols-4 gap-1.5 md:contents">
                  {RX_FIELDS.map((field) => {
                    const v = rxView(day, ex, ei, field);
                    return (
                      <RxInput
                        key={field}
                        field={field}
                        value={v.value}
                        placeholder={field === "rest" && group && group.pos < group.size - 1 && !v.value ? "sem" : v.placeholder}
                        exception={v.exception}
                        mixed={v.mixed}
                        weekHint={v.weekHint}
                        onChange={(val) => setRx(di, ei, field, val)}
                        onPatch={(patch) => setRxMany(di, ei, patch)}
                      />
                    );
                  })}
                </div>

                <div className={cn("col-span-3 md:col-span-1 min-w-0", !showObs && "hidden md:block")}>
                  <ExerciseNoteInput
                    coachId={coachId ?? null}
                    exercise={{ name: ex.name, gifKey: (ex as { gifKey?: string }).gifKey }}
                    value={ex.notes ?? ""}
                    onChange={(v) => updEx(di, ei, { notes: v })}
                    audioPath={(ex as { audioPath?: string }).audioPath}
                    onAudioChange={(p) => updEx(di, ei, { audioPath: p ?? undefined })}
                  />
                </div>
                {!showObs && (
                  <button
                    type="button"
                    onClick={() => setObsOpen((s) => ({ ...s, [rowId]: true }))}
                    className="md:hidden col-span-3 justify-self-start text-[11px] text-primary"
                  >
                    + obs
                  </button>
                )}

                <div className="hidden md:block justify-self-end">
                  <ExerciseMenu
                    name={ex.name}
                    substitutesCount={subs.length}
                    canMoveUp={si > 0}
                    canMoveDown={si < strengthList.length - 1}
                    onAlternatives={() => setTimeout(() => setAltOpen(rowId), 0)}
                    onToMobility={() => { updEx(di, ei, { is_mobility: true, groupId: undefined, flag: undefined, flagScope: undefined }); setMobOpen((s) => ({ ...s, [di]: true })); }}
                    onMove={(dir) => swapStrength(di, strengthList, si, dir)}
                    onDelete={() => removeExerciseAt(di, ei)}
                    onLinkNext={canLinkNext ? () => linkNext(di, si) : undefined}
                    onUnlink={group ? () => unlink(di, group.groupId) : undefined}
                    flag={flagOf(ex)}
                    onFlag={() => setTimeout(() => setFlagOpen(rowId), 0)}
                  />
                </div>

                {(() => {
                  const cad = rxView(day, ex, ei, "cadence").value;
                  return cadenceNote(cad) ? (
                    <CadenceNote value={cad} withCode className="col-span-3 md:col-start-2 md:col-span-6 -mt-0.5" />
                  ) : null;
                })()}

                {flagOf(ex) && (
                  <div className="col-span-3 md:col-start-2 md:col-span-6 justify-self-start">
                    <ExerciseFlagPill exercise={ex} onOpen={() => setFlagOpen(rowId)} />
                  </div>
                )}

                {si === 0 && strengthList.length > 1 && !periodOn && (
                  <button
                    type="button"
                    onClick={() => replicateBaseConfig(di, strengthList)}
                    className="col-span-3 md:col-start-2 md:col-span-6 justify-self-start inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                    title="Copia séries, reps, cadência e descanso deste exercício para os demais de força do treino"
                  >
                    <CopyPlus className="w-3 h-3" /> Replicar configuração para os outros ⬇️
                  </button>
                )}
              </>)}
              </SortableExerciseRow>
              </Fragment>
              );
            })}
              </SortableContext>
              <DragOverlay dropAnimation={null}>
                {(() => {
                  const dragged = draggingId ? (day.exercises as Array<{ __id?: string; name?: string }>).find((e, i) => rowIdOf(day.key)(e, i) === draggingId) : null;
                  if (!dragged) return null;
                  const mob = isMobilityExercise(dragged);
                  return (
                    <div className={cn("flex w-fit items-center gap-2 rounded-lg border-2 bg-card px-3 py-2 text-sm font-semibold shadow-xl cursor-grabbing", mob ? "border-sky-500/70 text-sky-500" : "border-primary/70 text-foreground")} data-testid="drag-overlay">
                      <GripVertical className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                      {mob ? <StretchHorizontal className="w-4 h-4" aria-hidden="true" /> : <Dumbbell className="w-4 h-4 text-primary" aria-hidden="true" />}
                      <span className="truncate max-w-[260px]">{dragged.name || "Exercício sem nome"}</span>
                    </div>
                  );
                })()}
              </DragOverlay>
            </DndContext>

            <div className="flex flex-wrap gap-2 mt-1">
              <Button size="sm" variant="outline" onClick={() => setPayload(applyDayExercisesChange(payload, di, [...day.exercises, makeEmptyExercise()]))} className="h-7 text-xs"><Plus className="w-3 h-3 mr-1" /> Exercício</Button>
              <Button size="sm" variant="outline" onClick={() => addBiset(di)} className="h-7 text-xs" title="Dois exercícios feitos em sequência, sem descanso entre eles" data-testid="add-biset"><Link2 className="w-3 h-3 mr-1" /> Bi-set</Button>
              <Button size="sm" variant="outline" onClick={() => setLibraryDayIndex(di)} className="h-7 text-xs border-primary/40 text-primary hover:bg-primary/10"><Library className="w-3 h-3 mr-1" /> Buscar exercício</Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPayload(applyDayExercisesChange(payload, di, [...day.exercises, makeEmptyExercise({ isMobility: true })]))}
                className="h-7 text-xs border-sky-500/50 text-sky-500 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <StretchHorizontal className="w-3 h-3 mr-1" /> Mobilidade
              </Button>
              {mobilityList.length === 0 && (
                <MobilityTemplateBar
                  coachId={coachId}
                  currentMobility={[]}
                  applyOnly
                  onApply={(exercises) => {
                    const additions = exercises.map((exercise) => exercise.__id ? exercise : { ...exercise, __id: makeEmptyExercise().__id });
                    setPayload(applyDayExercisesChange(payload, di, [...day.exercises, ...additions]));
                    setMobOpen((s) => ({ ...s, [di]: true }));
                  }}
                />
              )}
            </div>
          </div>
          </>)}
        </Card>
      );
      })}

      <Button variant="outline" className="w-full border-dashed" onClick={addDay}>
        <Plus className="w-4 h-4 mr-2" /> Adicionar treino ({positionLetter(payload.workouts.length)})
      </Button>

      {/* ── Descanso: observação dos dias de descanso (os dias escolhem-se na faixa da semana) ── */}
      <Card className="bg-card/40 border-dashed border-border/60 p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-muted text-muted-foreground flex items-center justify-center font-black text-xs shrink-0">OFF</div>
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold leading-tight">Descanso</p>
            <p className="text-[11px] text-muted-foreground">
              {restDays.length ? restDays.map((k) => ABBR[k]).join(" · ") : "Nenhum dia de descanso marcado"} — escolha os dias na faixa da semana.
            </p>
          </div>
        </div>
        <Textarea
          value={(payload as any).restNotes ?? ""}
          onChange={(e) => setPayload({ ...payload, restNotes: e.target.value } as any)}
          placeholder="Observação opcional para os dias de descanso (ex.: mobilidade leve, caminhada, sono/recuperação)."
          className="min-h-[60px] text-base md:text-sm bg-background/60"
        />
      </Card>

      {!isBusy && (
        <CardioSection
          cardio={payload.cardio ?? []}
          workouts={payload.workouts}
          weekDays={weekDays}
          letterOf={displayLetter}
          onChange={(next) => setPayload({ ...payload, cardio: next })}
        />
      )}

      <CoachExerciseLibraryDialog
        open={libraryDayIndex !== null}
        onOpenChange={(v) => { if (!v) setLibraryDayIndex(null); }}
        dayLabel={libraryDayIndex !== null ? `Treino ${positionLetter(libraryDayIndex)}` : undefined}
        existingKeys={
          libraryDayIndex !== null
            ? (payload.workouts[libraryDayIndex]?.exercises ?? []).map((e: any) => e.gifKey).filter(Boolean)
            : undefined
        }
        onConfirm={(items) => {
          if (libraryDayIndex === null) return;
          insertFromLibrary(libraryDayIndex, items);
        }}
      />
    </div>
  );
}
