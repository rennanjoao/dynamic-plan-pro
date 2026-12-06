/**
 * "Copiar de outro aluno" (suplementos): escolhe o aluno, marca os itens e
 * eles entram no protocolo aberto — somando aos atuais ou substituindo.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Copy, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ProtocolPayload } from "@/lib/protocolSchema";
import { loadStudentsWithSupplements, normSuppName, type StudentSupplements } from "@/lib/supplementCopy";

type Supp = ProtocolPayload["supplements"][number];
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function SupplementCopyDialog({
  open, onOpenChange, coachId, studentId, current, onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  coachId: string | null;
  studentId: string;
  current: Supp[];
  onConfirm: (src: StudentSupplements, picked: Set<number>, mode: "add" | "replace") => void;
}) {
  const [list, setList] = useState<StudentSupplements[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [src, setSrc] = useState<StudentSupplements | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<"add" | "replace">(current.length ? "add" : "replace");

  useEffect(() => {
    if (!open || !coachId) return;
    let alive = true;
    setList(null); setError(null); setSrc(null); setQ("");
    loadStudentsWithSupplements(coachId, studentId)
      .then((l) => { if (alive) setList(l); })
      .catch(() => { if (alive) setError("Não foi possível carregar os alunos agora. Tente de novo."); });
    return () => { alive = false; };
  }, [open, coachId, studentId]);

  const currentNames = useMemo(() => new Set(current.map((s) => normSuppName(s.name)).filter(Boolean)), [current]);
  const isDup = (s: Supp) => mode === "add" && currentNames.has(normSuppName(s.name));

  const choose = (s: StudentSupplements) => {
    setSrc(s);
    // Já marcados: todos com nome, menos os que este aluno já tem (no modo somar).
    setPicked(new Set(s.supplements.map((x, i) => [x, i] as const)
      .filter(([x]) => String(x?.name ?? "").trim() && !(current.length && currentNames.has(normSuppName(x.name))))
      .map(([, i]) => i)));
  };

  const shown = (list ?? []).filter((s) => {
    const t = norm(q.trim());
    return !t || norm(s.name).includes(t) || s.supplements.some((x) => norm(String(x.name ?? "")).includes(t));
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[88vh] overflow-y-auto" data-testid="supplement-copy-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Copy className="w-4 h-4 text-primary" aria-hidden="true" /> Copiar suplementos de outro aluno</DialogTitle>
          <DialogDescription>
            {src ? `Marque o que vem de ${src.name}.` : "Escolha o aluno. Os itens entram neste protocolo e só chegam ao aluno quando você publicar."}
          </DialogDescription>
        </DialogHeader>

        {!src && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar aluno ou suplemento" className="pl-8 h-9 text-base md:text-sm" aria-label="Buscar aluno ou suplemento" />
            </div>
            {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
            {!list && !error && (
              <div className="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-lg bg-muted/40 animate-pulse" />)}
              </div>
            )}
            {list && list.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">Nenhum outro aluno ativo tem suplementos no protocolo.</p>}
            {list && list.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">Nada encontrado para "{q}".</p>}
            <ul className="space-y-1.5">
              {shown.map((s) => {
                const names = s.supplements.map((x) => String(x.name ?? "").trim()).filter(Boolean);
                return (
                  <li key={s.studentId}>
                    <button
                      type="button"
                      onClick={() => choose(s)}
                      className="w-full text-left rounded-lg border border-border/60 px-3 py-2 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      data-testid="supplement-copy-student"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-semibold truncate flex-1">{s.name}</span>
                        <span className="text-[11px] text-muted-foreground shrink-0">{names.length} ite{names.length === 1 ? "m" : "ns"}{s.fromDraft ? " · rascunho" : ""}</span>
                      </span>
                      <span className="block text-[11px] text-muted-foreground truncate">{names.join(" · ")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {src && (
          <div className="space-y-3">
            <button type="button" onClick={() => setSrc(null)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-3 h-3" aria-hidden="true" /> Outro aluno
            </button>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{picked.size} de {src.supplements.filter((x) => String(x.name ?? "").trim()).length} marcados</span>
              <span className="flex gap-2">
                <button type="button" className="hover:text-foreground underline-offset-2 hover:underline" onClick={() => setPicked(new Set(src.supplements.map((_, i) => i).filter((i) => String(src.supplements[i]?.name ?? "").trim())))}>Marcar todos</button>
                <button type="button" className="hover:text-foreground underline-offset-2 hover:underline" onClick={() => setPicked(new Set())}>Nenhum</button>
              </span>
            </div>
            <ul className="space-y-1">
              {src.supplements.map((s, i) => {
                if (!String(s?.name ?? "").trim()) return null;
                const dup = isDup(s);
                return (
                  <li key={i}>
                    <label className={cn("flex items-start gap-2 rounded-md px-2 py-1.5 cursor-pointer hover:bg-muted/40", dup && "opacity-70")}>
                      <Checkbox
                        checked={picked.has(i)}
                        onCheckedChange={(v) => setPicked((p) => { const n = new Set(p); if (v === true) n.add(i); else n.delete(i); return n; })}
                        className="mt-0.5"
                        aria-label={s.name}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium break-words">{s.name}</span>
                        <span className="block text-[11px] text-muted-foreground break-words">
                          {[s.dose, s.timing].filter(Boolean).join(" · ") || "sem dose/horário"}
                          {dup && <span className="text-amber-600 dark:text-amber-300"> · este aluno já tem</span>}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {current.length > 0 && (
              <fieldset className="rounded-md border border-border/60 p-2 space-y-1">
                <legend className="px-1 text-[11px] text-muted-foreground">Este aluno já tem {current.length} suplemento{current.length > 1 ? "s" : ""}</legend>
                {(["add", "replace"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="radio" name="supp-copy-mode" checked={mode === m} onChange={() => setMode(m)} className="accent-primary" data-testid={`supplement-copy-mode-${m}`} />
                    {m === "add" ? "Somar aos atuais" : "Substituir os atuais"}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="button" size="sm" disabled={!picked.size} onClick={() => onConfirm(src, picked, mode)} data-testid="supplement-copy-confirm">
                Copiar {picked.size} suplemento{picked.size === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default SupplementCopyDialog;
