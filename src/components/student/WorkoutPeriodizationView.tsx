import { Fragment, useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { ExerciseAudioPlayer } from "@/components/shared/ExerciseAudioPlayer";
import { CadenceInfoButton, CadenceNote } from "@/components/shared/CadenceInfo";
import { ExerciseFlagBadge } from "@/components/shared/ExerciseFlagBadge";
import { ExerciseGroupHeader, GroupBadge, groupCardClass } from "@/components/shared/ExerciseGroupHeader";
import { groupInfoAt, groupRests, type GroupInfo } from "@/lib/exerciseGroups";
import { formatCadence } from "@/lib/cadence";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MoreVertical, Pencil, Check, Play, StretchHorizontal } from "lucide-react";
import { DEFAULT_WEEKS, type WeekMeta } from "@/lib/periodizationDefaults";
import { isMobilityExercise } from "@/lib/protocolSchema";
import { MobilityExerciseRow } from "@/components/student/MobilityExerciseRow";
import { ExerciseNameButton } from "@/components/shared/ExerciseNameButton";
import { resolveExerciseInWeek, type PeriodizationLike } from "@/lib/prescriptionResolve";

/* ---------- Tipos ---------- */
interface Exercise {
  __id?: string;
  name: string;
  sets?: string;
  reps?: string;
  cadence?: string;
  rest?: string;
  notes?: string;
  /** Flag de mobilidade (ver isMobilityExercise em lib/protocolSchema) — usada
   *  para tirar esses itens da lista de força e mostrá-los no bloco próprio. */
  is_mobility?: boolean;
  /** Chave de match direto na biblioteca de gifs (lib/exerciseLibrary). */
  gifKey?: string;
  /** Áudio do coach (bucket exercise-audio). */
  audioPath?: string;
  /** Bi-set: mesmo groupId nos exercícios vizinhos (lib/exerciseGroups). */
  groupId?: string;
  /** Sinalização de esforço do coach na escala RIR e em quais séries vale (lib/exerciseFlags). */
  flag?: string;
  flagScope?: string;
}
interface WorkoutDay {
  key: string;
  focus?: string;
  exercises?: Exercise[];
}
/* ---------- Props ---------- */
interface Props {
  workouts: WorkoutDay[];
  renderLegacy: () => React.ReactNode;
  allowEdit?: boolean;
  /** Callback para iniciar o modo treino num dia específico — vem do WorkoutPlan */
  onStartWorkout?: (dayKey: string, week?: number) => void;
  initialWeek?: number;
  /** Semana exibida, controlada pelo pai (ex.: para a progressão de carga acompanhar a escolha do aluno). */
  selectedWeek?: number;
  /** Chamado quando o aluno toca em outra semana. */
  onActiveWeekChange?: (week: number) => void;
  periodization?: {
    enabled?: boolean;
    weeks?: WeekMeta[];
    overrides?: Record<string, Record<string, Partial<Exercise> & { exerciseId?: string }>>;
  };
}

type ExerciseOverride = Partial<Exercise> & { exerciseId?: string };
type Overrides = Record<number, Record<string, ExerciseOverride>>;

function exId(day: WorkoutDay, idx: number) {
  return `${day.key}_${idx}`;
}

/**
 * Bloco "Mobilidade pré-treino" dentro da visão periodizada — mesmo padrão do
 * MobilityBlock usado no accordion legado (WorkoutPlan.tsx), reaproveitando o
 * MobilityExerciseRow compartilhado (nome + miniatura clicáveis, abrindo o
 * gif de execução via ExerciseGifDialog). Sem este bloco, os itens de
 * mobilidade caíam direto no ExerciseRow abaixo — misturados com força e sem
 * nenhuma prévia de mídia, já que ExerciseRow não sabe lidar com gif.
 * Fechado por padrão; some da tela quando o dia não tem mobilidade.
 */
function PeriodizedMobilityBlock({ exercises }: { exercises: (Exercise & { __id: string })[] }) {
  if (exercises.length === 0) return null;
  return (
    <Accordion type="single" collapsible>
      <AccordionItem value="mobility" className="border-0">
        <AccordionTrigger className="py-2 hover:no-underline">
          <span className="flex items-center gap-2 text-sm font-bold text-primary">
            <StretchHorizontal className="w-4 h-4" />
            Mobilidade pré-treino
            <Badge variant="outline" className="text-[11px] border-primary/40 text-primary">
              {exercises.length}
            </Badge>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-2 space-y-2">
          {exercises.map((ex) => (
            <MobilityExerciseRow key={ex.__id} ex={ex} />
          ))}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

export default function WorkoutPeriodizationView({
  workouts,
  renderLegacy,
  allowEdit = false,
  onStartWorkout,
  initialWeek,
  selectedWeek,
  onActiveWeekChange,
  periodization,
}: Props) {
  const incomingWeeks =
    periodization?.weeks && periodization.weeks.length === 4
      ? periodization.weeks
      : DEFAULT_WEEKS;

  const incomingOverrides: Overrides = {};
  if (periodization?.overrides) {
    for (const [k, v] of Object.entries(periodization.overrides)) {
      const idx = Number(k);
      if (!Number.isNaN(idx)) incomingOverrides[idx] = v as Record<string, ExerciseOverride>;
    }
  }

  const initialOn = allowEdit
    ? !!periodization?.enabled
    : periodization?.enabled ?? true;

  const [periodizationOn, setPeriodizationOn] = useState(initialOn);
  const [internalWeek, setInternalWeek] = useState(initialWeek ?? 0);
  // Controlado pelo pai quando `selectedWeek` é informado; senão guarda a escolha aqui mesmo.
  const activeWeek = selectedWeek ?? internalWeek;
  const setActiveWeek = (week: number) => {
    setInternalWeek(week);
    onActiveWeekChange?.(week);
  };
  const [editMode, setEditMode] = useState(false);
  const [weeks, setWeeks] = useState<WeekMeta[]>(incomingWeeks);
  const [overrides, setOverrides] = useState<Overrides>(incomingOverrides);

  const currentWeek = weeks[activeWeek];

  const updateWeek = (field: keyof WeekMeta, value: string) => {
    setWeeks((prev) => prev.map((w, i) => (i === activeWeek ? { ...w, [field]: value } : w)));
  };

  const setOverride = (weekIdx: number, exerciseId: string, patch: ExerciseOverride) => {
    setOverrides((prev) => ({
      ...prev,
      [weekIdx]: {
        ...(prev[weekIdx] || {}),
        [exerciseId]: { ...(prev[weekIdx]?.[exerciseId] || {}), ...patch },
      },
    }));
  };

  // Mesma regra do Modo Treino e da prévia do coach: exceção da semana >
  // valor da semana > exercício (src/lib/prescriptionResolve.ts).
  const resolvedExercises = useMemo(() => {
    const per: PeriodizationLike = { enabled: true, weeks, overrides: overrides as unknown as PeriodizationLike["overrides"] };
    return workouts.map((day) => ({
      ...day,
      exercises: (day.exercises || []).map((ex, idx) => {
        const r = resolveExerciseInWeek(ex as Exercise & Record<string, unknown>, per, activeWeek, day.key, idx);
        return { ...r, __id: ex.__id || exId(day, idx) } as Exercise & { __id: string };
      }),
    }));
  }, [workouts, overrides, activeWeek, weeks]);

  return (
    <div className="space-y-4">
      {/* Toggle — só coach vê */}
      {allowEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-border bg-card">
          <div className="flex items-center gap-3">
            <Switch
              checked={periodizationOn}
              onCheckedChange={setPeriodizationOn}
              id="periodization-toggle"
            />
            <Label htmlFor="periodization-toggle" className="text-sm font-semibold cursor-pointer">
              Ativar Periodização
            </Label>
          </div>
          {periodizationOn && (
            <Button
              size="sm"
              variant={editMode ? "default" : "outline"}
              onClick={() => setEditMode((v) => !v)}
            >
              {editMode ? (
                <><Check className="w-4 h-4 mr-1" />Concluir</>
              ) : (
                <><Pencil className="w-4 h-4 mr-1" />Modo Edição</>
              )}
            </Button>
          )}
        </div>
      )}

      {/* Legado — só coach quando periodização OFF */}
      {allowEdit && !periodizationOn && renderLegacy()}

      {/* Visão periodizada */}
      {periodizationOn && (
        <>
          {/* Abas de semana */}
          <div className="grid grid-cols-4 gap-2">
            {weeks.map((w, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveWeek(i)}
                className={`px-2 py-2 rounded-lg text-xs font-bold border transition ${
                  activeWeek === i
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-muted/50"
                }`}
              >
                {editMode ? (
                  <Input
                    value={w.label}
                    onChange={(e) => updateWeek("label", e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="h-7 text-xs bg-background text-foreground"
                  />
                ) : (
                  `Semana ${i + 1}`
                )}
              </button>
            ))}
          </div>

          {/* Meta da semana */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-3 rounded-xl border border-primary/30 bg-primary/5">
            {(["sets", "reps", "rest", "cadence"] as const).map((k) => (
              <div key={k} className="text-center">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1 flex items-center justify-center gap-1">
                  {k === "sets" ? "Séries" : k === "reps" ? "Reps" : k === "rest" ? "Descanso" : "Cadência"}
                  {k === "cadence" && !editMode && currentWeek.cadence && <CadenceInfoButton value={currentWeek.cadence} />}
                </p>
                {editMode ? (
                  <Input
                    value={currentWeek[k]}
                    onChange={(e) => updateWeek(k, e.target.value)}
                    className="h-8 text-xs text-center"
                  />
                ) : (
                  <p className={`font-semibold text-sm text-foreground ${k === "cadence" ? "tabular-nums tracking-wider" : ""}`}>
                    {k === "cadence" ? formatCadence(currentWeek[k]) : currentWeek[k]}
                  </p>
                )}
                {k === "cadence" && !editMode && <CadenceNote value={currentWeek.cadence} className="mt-0.5 text-[10px]" />}
              </div>
            ))}
          </div>

          {/* Cards de treino com botão Iniciar */}
          {workouts.length === 0 ? (
            <p className="text-center text-muted-foreground italic py-10">
              Nenhum exercício publicado.
            </p>
          ) : (
            <Accordion type="single" collapsible className="w-full space-y-3">
              {resolvedExercises.map((day, i) => {
                // [FIX Tarefa 9] Letra exibida = posição no array; day.key
                // continua sendo o identificador estável passado ao
                // onStartWorkout (grava em workout_sessions.workout_key).
                const letter = String.fromCharCode(65 + i);
                // Mobilidade sai da lista de força e vai pro bloco próprio
                // (PeriodizedMobilityBlock) — mesma regra do accordion legado,
                // aplicada aqui porque esta é a view que de fato renderiza
                // para o aluno quando a periodização está ativa.
                const allExercises = day.exercises as (Exercise & { __id: string })[];
                const mobilityExercises = allExercises.filter((ex) => isMobilityExercise(ex));
                const strengthExercises = allExercises.filter((ex) => !isMobilityExercise(ex));
                // Descanso entre os do bi-set vem do exercício (não da semana).
                const rawRestById = new Map((workouts.find((w) => w.key === day.key)?.exercises ?? []).map((e, k) => [e.__id ?? `${day.key}_${k}`, e.rest]));
                const rawRests = strengthExercises.map((e) => (rawRestById.has(e.__id) ? rawRestById.get(e.__id) : e.rest));
                return (
                <AccordionItem
                  key={i}
                  value={`pw-${i}`}
                  className="bg-card border border-border rounded-xl overflow-hidden"
                >
                  <div className="flex items-center gap-2 px-3 sm:px-4">
                    <div className="min-w-0 flex-1">
                      <AccordionTrigger className="w-full min-w-0 px-1 py-3 hover:no-underline hover:bg-muted/30">
                        <div className="flex items-center gap-2 sm:gap-3 text-left flex-1 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-black shrink-0">
                            {letter}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-sm">Treino {letter}</h3>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {day.focus || "Geral"}
                            </p>
                          </div>
                        </div>
                      </AccordionTrigger>
                    </div>
                    {/* Fica fora do AccordionTrigger para não criar botão dentro de
                        botão e para manter uma largura estável em qualquer mobile. */}
                    {!allowEdit && onStartWorkout && (
                      <Button
                        type="button"
                        onClick={() => onStartWorkout(day.key, activeWeek)}
                        className="shrink-0 inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 h-auto bg-primary rounded-full text-primary-foreground text-[11px] font-bold whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-primary-foreground" />
                        <span>Iniciar</span>
                      </Button>
                    )}
                  </div>

                  <AccordionContent className="px-4 pb-4 border-t border-border/40 space-y-3 pt-3">
                    <PeriodizedMobilityBlock exercises={mobilityExercises} />
                    {strengthExercises.map((ex, si) => {
                      const group = groupInfoAt(strengthExercises, si);
                      const gr = group ? groupRests(rawRests, group, strengthExercises[group.end]?.rest) : null;
                      return (
                      <Fragment key={ex.__id}>
                      {group?.pos === 0 && !editMode && <ExerciseGroupHeader size={group.size} rest={gr?.after} between={gr?.between} />}
                      <ExerciseRow
                        exercise={ex}
                        group={editMode ? null : group}
                        betweenRest={gr?.between ?? null}
                        editMode={editMode}
        onPatch={(patch) => setOverride(activeWeek, ex.__id, { exerciseId: ex.__id, ...patch })}
                      />
                      </Fragment>
                      );
                    })}
                  </AccordionContent>
                </AccordionItem>
                );
              })}
            </Accordion>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Linha do exercício ---------- */
function ExerciseRow({
  exercise,
  group = null,
  betweenRest = null,
  editMode,
  onPatch,
}: {
  exercise: Exercise;
  /** Bi-set: card colado aos outros do grupo; descanso só no último. */
  group?: GroupInfo | null;
  betweenRest?: string | null;
  editMode: boolean;
  onPatch: (p: Partial<Exercise>) => void;
}) {
  return (
    <div className={cn("bg-background border border-border/50 rounded-lg p-3", groupCardClass(group))}>
      <div className="flex items-start justify-between gap-2 mb-2">
        {editMode ? (
          <Input
            value={exercise.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            className="h-8 text-sm font-bold"
          />
        ) : (
          <h4 className="font-bold text-sm text-primary flex-1 flex items-start gap-2">
            <GroupBadge group={group} />
            {/* Nome + miniatura clicáveis: abrem o gif de execução em tamanho
                grande (ExerciseGifDialog), sem precisar iniciar o treino —
                mesmo componente já usado no accordion legado. */}
            <ExerciseNameButton name={exercise.name} gifKey={exercise.gifKey} withThumb />
          </h4>
        )}
        {editMode && (
          <Popover>
            <PopoverTrigger asChild>
              <Button aria-label="Mais opções" size="icon" variant="ghost" className="h-7 w-7 shrink-0">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="left" className="w-56 p-2 space-y-1">
              <p className="text-[11px] text-muted-foreground px-2 pb-1">
                Override apenas nesta semana
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="w-full justify-start text-xs"
                onClick={() => {
                  const replacement = window.prompt("Novo nome do exercício:", exercise.name);
                  if (replacement) onPatch({ name: replacement });
                }}
              >
                Substituir exercício
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="w-full justify-start text-xs"
                onClick={() =>
                  onPatch({
                    notes: window.prompt("Observação:", exercise.notes || "") || "",
                  })
                }
              >
                Adicionar observação
              </Button>
            </PopoverContent>
          </Popover>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {(["sets", "reps", "cadence", "rest"] as const).map((k) => (
          <div key={k} className="bg-muted/50 p-2 rounded text-center">
            <p className="text-[11px] text-muted-foreground uppercase flex items-center justify-center gap-1">
              {k === "sets" ? "Séries" : k === "reps" ? "Reps" : k === "cadence" ? "Cadência" : "Descanso"}
              {k === "cadence" && !editMode && exercise.cadence && <CadenceInfoButton value={exercise.cadence} />}
            </p>
            {editMode ? (
              <Input
                value={(exercise as any)[k] || ""}
                onChange={(e) => onPatch({ [k]: e.target.value } as Partial<Exercise>)}
                className="h-7 text-xs text-center mt-1"
              />
            ) : (
              <p className={`font-semibold text-sm ${k === "cadence" ? "tabular-nums tracking-wider" : ""}`}>
                {(k === "cadence"
                  ? formatCadence(exercise.cadence)
                  : k === "rest" && group && group.pos < group.size - 1 ? betweenRest ?? "sem" : (exercise as any)[k]) || "-"}
              </p>
            )}
            {k === "cadence" && !editMode && <CadenceNote value={exercise.cadence} className="mt-0.5 text-[10px]" />}
          </div>
        ))}
      </div>
      {!editMode && <ExerciseFlagBadge exercise={exercise} className="mt-2" />}
      {exercise.notes && !editMode && (
        <p className="text-xs text-muted-foreground mt-2 italic bg-muted/30 p-2 rounded border-l-2 border-primary/50">
          {exercise.notes}
        </p>
      )}
      {exercise.audioPath && !editMode && <ExerciseAudioPlayer path={exercise.audioPath} className="mt-2" />}
    </div>
  );
}
