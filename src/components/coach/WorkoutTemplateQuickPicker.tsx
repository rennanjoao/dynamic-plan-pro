// WorkoutTemplateQuickPicker — fluxo rápido de treino, direto na aba de
// Workouts: aplicar/salvar um bloco de treino em 1-2 cliques. Wrapper fino
// sobre SectionTemplateQuickPicker (casca compartilhada com Dieta e
// Periodização) com a lógica e as strings específicas de treino.
import { toast } from "sonner";
import { useConfirm } from "@/components/ConfirmProvider";
import type { ProtocolPayload } from "@/lib/protocolSchema";
import {
  listWorkoutBlockTemplates,
  saveWorkoutBlockAsTemplate,
  injectWorkoutBlock,
  type WorkoutBlockTemplate,
} from "@/lib/workoutTemplates";
import { SectionTemplateQuickPicker } from "./SectionTemplateQuickPicker";
import { formatDatePtBR } from "@/lib/formatDate";
import { fillDefaultNotes, useExerciseNotes } from "@/hooks/useExerciseNotes";

export function WorkoutTemplateQuickPicker({
  payload,
  setPayload,
  coachId,
}: {
  payload: ProtocolPayload;
  setPayload: (p: ProtocolPayload) => void;
  coachId: string | null;
}) {
  const confirm = useConfirm();
  const { data: savedNotes } = useExerciseNotes(coachId);

  /** @returns `false` se o coach cancelou a confirmação (mantém o popover aberto). */
  async function applyTemplate(tpl: WorkoutBlockTemplate, mode: "filled" | "empty") {
    const hasContent = payload.workouts.some((d) => d.exercises.length > 0);
    if (hasContent && !(await confirm({
      title: "Substituir dias de treino",
      description: "Os dias de treino atuais serão substituídos pelos do modelo. Dieta, macros, suplementos e diretrizes não são afetados. Continuar?",
      confirmLabel: "Aplicar",
    }))) return false;
    // Exercício do modelo sem obs recebe a obs padrão do coach (a obs do modelo tem prioridade).
    const block = { ...tpl.payload, workouts: tpl.payload.workouts.map((d) => ({ ...d, exercises: fillDefaultNotes(d.exercises, savedNotes) })) };
    setPayload(injectWorkoutBlock(payload, block, mode));
    toast.success(mode === "filled" ? `"${tpl.name}" aplicado` : `Estrutura de "${tpl.name}" aplicada`);
  }

  const canSave = payload.workouts.some((d) => d.exercises.length > 0);

  return (
    <SectionTemplateQuickPicker<WorkoutBlockTemplate>
      coachId={coachId}
      applyLabel="Aplicar treino"
      applyPlaceholder="Buscar modelo de treino..."
      emptyLabel="Nenhum modelo encontrado."
      loadItems={listWorkoutBlockTemplates}
      onApply={(tpl) => applyTemplate(tpl, "filled")}
      searchValue={(tpl) => `${tpl.name} ${tpl.division ?? ""} ${tpl.profile ?? ""}`}
      secondaryAction={{
        title: "Aplicar só a estrutura, sem exercícios",
        label: "só estrutura",
        onSelect: (tpl) => applyTemplate(tpl, "empty"),
      }}
      canSave={canSave}
      saveLabel="Salvar treino"
      savingHint="Salvar dias de treino atuais como modelo"
      defaultSaveName={() => `Treino ${formatDatePtBR(new Date())}`}
      onSave={({ name, existingId }) =>
        saveWorkoutBlockAsTemplate({
          coachId: coachId as string,
          name,
          workouts: payload.workouts,
          periodization: payload.periodization?.enabled ? payload.periodization : undefined,
          existingId,
        })
      }
    />
  );
}
