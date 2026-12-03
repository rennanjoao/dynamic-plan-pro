/**
 * PauseStudentDialog — pausar um aluno sem tirar do painel.
 * Pausado: fora do radar de alertas, sem análise automática de IA e sem
 * lembrete de check-in. O acesso do aluno ao app não muda aqui.
 */
import { useEffect, useState } from "react";
import { Loader2, PauseCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function PauseStudentDialog({
  open, onOpenChange, studentName, onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  studentName: string;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setReason(""); }, [open]);

  const confirm = async () => {
    setSaving(true);
    try { await onConfirm(reason.trim()); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PauseCircle className="w-5 h-5 text-primary" /> Pausar {studentName}?</DialogTitle>
          <DialogDescription>Continua no seu painel, com todo o histórico. Enquanto estiver pausado:</DialogDescription>
        </DialogHeader>
        <ul className="text-sm text-foreground/85 space-y-1 list-disc pl-5">
          <li>sai do radar de alertas e da fila de prioridade;</li>
          <li>a IA não faz análise automática dos check-ins, fotos e anamnese dele;</li>
          <li>não recebe lembrete de check-in por e-mail.</li>
        </ul>
        <p className="text-xs text-muted-foreground">O acesso dele ao app não muda; isso continua pelo Financeiro. Você retoma quando quiser.</p>
        <div className="space-y-1">
          <Label htmlFor="pause-reason" className="text-xs">Motivo (opcional, só você vê)</Label>
          <Input
            id="pause-reason"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: pausou a consultoria, viajando, saiu"
          />
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={confirm} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Pausar aluno
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default PauseStudentDialog;
