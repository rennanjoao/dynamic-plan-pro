import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { StudentStatus } from "@/hooks/useCoachStudents";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { sb } from "@/integrations/supabase/untyped";
import { Private } from "@/components/coach/PrivacyMode";
import { localDateKey } from "@/lib/dateOnly";

/** AAAA-MM-DD de hoje + n dias (dia local). */
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDateKey(d);
}

export function StudentFeedbackConfigDialog({
  student, coachId, open, onClose, onSaved,
}: {
  student: StudentStatus | null;
  coachId: string | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [interval, setIntervalDays] = useState<number>(14);
  const [warning, setWarning] = useState<number>(14);
  const [critical, setCritical] = useState<number>(16);
  // Adiar o alerta de atraso até este dia (vazio = sem adiamento).
  const [snoozeUntil, setSnoozeUntil] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && student) {
      setIntervalDays(student.feedbackIntervalDays ?? 14);
      setWarning(student.warningDays ?? 14);
      setCritical(student.criticalDays ?? 16);
      setSnoozeUntil(student.snoozedUntil ?? "");
    }
  }, [open, student]);

  const save = async () => {
    if (!student || !coachId) return;
    if (interval <= 0 || warning <= 0 || critical <= 0) {
      toast.error("Todos os valores devem ser maiores que zero");
      return;
    }
    if (critical < warning) {
      toast.error("Dias para Crítico deve ser maior ou igual a Atenção");
      return;
    }
    setSaving(true);
    try {
      const { error } = await sb
        .from("coach_students")
        .update({
          feedback_interval_days: interval,
          warning_days: warning,
          critical_days: critical,
        })
        .eq("coach_id", coachId)
        .eq("student_id", student.id);
      if (error) throw error;
      // Adiamento em chamada própria: se a coluna ainda não existir no banco,
      // os limites acima continuam sendo salvos.
      if ((snoozeUntil || null) !== (student.snoozedUntil ?? null)) {
        const { error: snoozeErr } = await sb
          .from("coach_students")
          .update({ feedback_snoozed_until: snoozeUntil || null })
          .eq("coach_id", coachId)
          .eq("student_id", student.id);
        if (snoozeErr) throw new Error("Limites salvos, mas não deu para adiar o alerta: " + snoozeErr.message);
      }
      toast.success("Configuração de feedback atualizada");
      onSaved();
      onClose();
    } catch (e) {
      toast.error("Erro ao salvar: " + (e instanceof Error ? e.message : "erro desconhecido"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Feedback — <Private>{student?.name ?? "Aluno"}</Private></DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="fb-interval" className="text-xs">Intervalo de feedback (dias)</Label>
            <Input id="fb-interval" type="number" min={1} value={interval} onChange={(e) => setIntervalDays(Number(e.target.value))} />
            <p className="text-[10px] text-muted-foreground">A cada quantos dias o aluno deve enviar check-in.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fb-warning" className="text-xs">Dias para Atenção</Label>
            <Input id="fb-warning" type="number" min={1} value={warning} onChange={(e) => setWarning(Number(e.target.value))} />
            <p className="text-[10px] text-muted-foreground">A partir desse número, o aluno aparece em amarelo.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fb-critical" className="text-xs">Dias para Crítico</Label>
            <Input id="fb-critical" type="number" min={1} value={critical} onChange={(e) => setCritical(Number(e.target.value))} />
            <p className="text-[10px] text-muted-foreground">A partir desse número, o aluno aparece em vermelho.</p>
          </div>
          <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3" data-testid="snooze-section">
            <Label htmlFor="fb-snooze" className="text-xs">Adiar o alerta de atraso</Label>
            <p className="text-[10px] text-muted-foreground">
              Até a data escolhida não há alerta de atraso: nem no seu painel, nem no app do aluno, nem por e-mail. Depois dela volta sozinho.
              {student && student.daysSinceLastFeedback > 0 && ` Hoje: ${student.daysSinceLastFeedback} dias sem check-in.`}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {[3, 5, 7].map((n) => (
                <Button key={n} type="button" size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setSnoozeUntil(inDays(n))}>
                  +{n} dias
                </Button>
              ))}
              <Input
                id="fb-snooze"
                type="date"
                min={localDateKey()}
                value={snoozeUntil}
                onChange={(e) => setSnoozeUntil(e.target.value)}
                className="h-8 w-[9.5rem] text-xs"
              />
              {snoozeUntil && (
                <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" onClick={() => setSnoozeUntil("")}>
                  Remover
                </Button>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Salvar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default StudentFeedbackConfigDialog;
