/**
 * "Minhas observações padrão": tudo o que o coach salvou como padrão por
 * exercício (observação e áudio), num lugar só. Dá para buscar, editar,
 * gravar/trocar o áudio, excluir, criar um padrão novo e — opcional —
 * aplicar aos treinos ativos dos alunos (com prévia, sem nada automático).
 */
import { useEffect, useMemo, useState } from "react";
import { BookmarkCheck, Mic, Pencil, Plus, Search, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/ConfirmProvider";
import { ExercisePickerInput } from "@/components/coach/ExercisePickerInput";
import { ExerciseAudioPlayer } from "@/components/shared/ExerciseAudioPlayer";
import { ExerciseAudioRecorder } from "@/components/coach/protocol-builder/ExerciseAudioControl";
import {
  EXERCISE_NOTE_MAX, exerciseNoteKeys, groupExerciseDefaults, saveExerciseDefault, useExerciseNotes,
  type ExerciseDefaultGroup,
} from "@/hooks/useExerciseNotes";
import { applyDefaultToTarget, planApplyDefault, type ApplyTarget, type DefaultChange } from "@/lib/exerciseDefaultsApply";
import { toExerciseKey } from "@/lib/workoutTypes";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "");
const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function ApplyPanel({ coachId, change, onClose }: { coachId: string; change: DefaultChange; onClose: () => void }) {
  const [targets, setTargets] = useState<ApplyTarget[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setLoadError(null);
    try {
      const t = await planApplyDefault(coachId, change);
      setTargets(t);
      setSelected(new Set(t.map((x) => x.studentId)));
    } catch (e) {
      setLoadError(errMsg(e, "Não foi possível montar a prévia."));
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);

  const apply = async () => {
    if (!targets) return;
    setApplying(true);
    const chosen = targets.filter((t) => selected.has(t.studentId));
    const results = [];
    for (const t of chosen) results.push(await applyDefaultToTarget(coachId, t));
    setApplying(false);
    const ok = results.filter((r) => r.ok);
    const fail = results.filter((r) => !r.ok);
    const published = ok.filter((r) => r.ok && r.mode === "publish").length;
    const drafted = ok.length - published;
    if (ok.length) {
      toast.success([
        published ? `Aplicado e publicado para ${published} aluno${published > 1 ? "s" : ""}` : "",
        drafted ? `${drafted} no rascunho (chega ao aluno quando você publicar)` : "",
      ].filter(Boolean).join(" · ") + ".");
    }
    if (fail.length) toast.error(`Não deu certo para: ${fail.map((r) => `${r.name} (${!r.ok ? r.error : ""})`).join("; ")}`);
    onClose();
  };

  return (
    <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5 space-y-2" data-testid="apply-panel">
      <p className="text-xs font-semibold">Aplicar aos treinos ativos</p>
      <p className="text-[11px] text-muted-foreground">
        Só muda este exercício onde a obs/áudio está vazio ou igual ao padrão antigo. O que você escreveu à mão para um aluno fica como está.
      </p>
      {loading && <p className="text-[11px] text-muted-foreground">Procurando nos protocolos ativos…</p>}
      {loadError && <p className="text-[11px] text-destructive" role="alert">{loadError}</p>}
      {targets && targets.length === 0 && (
        <p className="text-[11px] text-muted-foreground">Nenhum treino ativo precisa mudar: ou o exercício não está nos treinos, ou já está com este padrão.</p>
      )}
      {targets && targets.length > 0 && (
        <ul className="max-h-48 overflow-y-auto space-y-1 pr-1">
          {targets.map((t) => (
            <li key={t.studentId}>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox
                  checked={selected.has(t.studentId)}
                  onCheckedChange={(v) => setSelected((s) => { const n = new Set(s); if (v === true) n.add(t.studentId); else n.delete(t.studentId); return n; })}
                  aria-label={`Aplicar para ${t.name}`}
                />
                <span className="truncate flex-1">{t.name}</span>
                <span className="text-[11px] text-muted-foreground shrink-0">{t.count} exercício{t.count > 1 ? "s" : ""}</span>
                {t.mode === "draft" && <span className="text-[11px] text-amber-600 dark:text-amber-300 shrink-0" title="Este aluno tem rascunho aberto: a mudança entra no rascunho">rascunho</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={onClose} disabled={applying}>Fechar</Button>
        {targets && targets.length > 0 && (
          <Button type="button" size="sm" className="h-7 text-xs gap-1" onClick={() => void apply()} disabled={applying || !selected.size} data-testid="apply-confirm">
            <Send className="w-3 h-3" aria-hidden="true" /> {applying ? "Aplicando…" : `Aplicar para ${selected.size} aluno${selected.size === 1 ? "" : "s"}`}
          </Button>
        )}
      </div>
    </div>
  );
}

function DefaultRow({ coachId, group }: { coachId: string; group: ExerciseDefaultGroup }) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(group.notes ?? "");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  // Última mudança (com os valores antigos), para o "Aplicar aos treinos ativos" trocar também o padrão antigo.
  const [change, setChange] = useState<DefaultChange | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const name = group.name ?? group.keys[0];

  const write = async (patch: { notes?: string | null; audioPath?: string | null }, done: string) => {
    setBusy(true);
    const before: DefaultChange = { keys: group.keys, oldNotes: group.notes, newNotes: group.notes, oldAudio: group.audioPath, newAudio: group.audioPath };
    try {
      await saveExerciseDefault(coachId, { keys: group.keys, name: group.name, ...patch });
      const next: DefaultChange = {
        ...before,
        newNotes: patch.notes === undefined ? group.notes : (patch.notes ?? "").trim() || null,
        newAudio: patch.audioPath === undefined ? group.audioPath : patch.audioPath || null,
      };
      if (next.newNotes || next.newAudio) setChange(next);
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Não foi possível salvar."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirm({
      title: `Excluir o padrão de "${name}"?`,
      description: "A observação e o áudio deixam de vir prontos nos próximos treinos. Os treinos que os alunos já têm não mudam.",
      confirmLabel: "Excluir",
      destructive: true,
    }))) return;
    await write({ notes: null, audioPath: null }, `Padrão de "${name}" excluído.`);
  };

  const pendingChange = change ?? { keys: group.keys, oldNotes: group.notes, newNotes: group.notes, oldAudio: group.audioPath, newAudio: group.audioPath };
  return (
    <li className="rounded-lg border border-border/60 p-2.5 space-y-2" data-testid="exercise-default-row">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate">{name}</p>
          {group.updatedAt && <p className="text-[11px] text-muted-foreground">atualizado em {fmt(group.updatedAt)}</p>}
        </div>
        <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => void remove()} disabled={busy} aria-label={`Excluir padrão de ${name}`}>
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      </div>

      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="min-h-[64px] text-base md:text-sm"
            aria-label={`Observação padrão de ${name}`}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <span className={`text-[11px] tabular-nums ${draft.trim().length > EXERCISE_NOTE_MAX ? "text-destructive" : "text-muted-foreground"}`}>{draft.trim().length}/{EXERCISE_NOTE_MAX}</span>
            <div className="ml-auto flex gap-2">
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditing(false); setDraft(group.notes ?? ""); }} disabled={busy}>Cancelar</Button>
              <Button
                type="button" size="sm" className="h-7 text-xs" disabled={busy || draft.trim().length > EXERCISE_NOTE_MAX}
                onClick={async () => { if (await write({ notes: draft }, `Observação padrão de "${name}" salva.`)) setEditing(false); }}
              >Salvar</Button>
            </div>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setDraft(group.notes ?? ""); setEditing(true); }} className="group w-full text-left rounded-md bg-muted/30 px-2 py-1.5 hover:bg-muted/50">
          <span className="flex items-start gap-2">
            <span className={`text-xs flex-1 whitespace-pre-wrap break-words ${group.notes ? "" : "text-muted-foreground italic"}`}>{group.notes || "Sem observação padrão — clique para escrever"}</span>
            <Pencil className="w-3 h-3 mt-0.5 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100" aria-hidden="true" />
          </span>
        </button>
      )}

      {recording ? (
        <ExerciseAudioRecorder
          coachId={coachId}
          exerciseName={name}
          hasDefault={!!group.audioPath}
          defaultChecked={null}
          onCancel={() => setRecording(false)}
          onSaved={async (path) => { if (await write({ audioPath: path }, `Áudio padrão de "${name}" salvo.`)) setRecording(false); }}
        />
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          {group.audioPath ? (
            <>
              <ExerciseAudioPlayer path={group.audioPath} label="Áudio padrão" tone="compact" />
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => setRecording(true)} disabled={busy}><Mic className="w-3 h-3" aria-hidden="true" /> Regravar</Button>
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground" onClick={() => void write({ audioPath: null }, `Áudio padrão de "${name}" removido.`)} disabled={busy}>Remover áudio</Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setRecording(true)} disabled={busy} data-testid="default-record-audio">
              <Mic className="w-3 h-3" aria-hidden="true" /> Gravar áudio padrão
            </Button>
          )}
          {(group.notes || group.audioPath) && !applyOpen && (
            <Button type="button" size="sm" variant={change ? "default" : "ghost"} className="h-7 text-xs gap-1 ml-auto" onClick={() => setApplyOpen(true)} data-testid="apply-open">
              <Send className="w-3 h-3" aria-hidden="true" /> Aplicar aos treinos ativos
            </Button>
          )}
        </div>
      )}
      {applyOpen && <ApplyPanel coachId={coachId} change={pendingChange} onClose={() => { setApplyOpen(false); setChange(null); }} />}
    </li>
  );
}

function NewDefault({ coachId, onDone }: { coachId: string; onDone: () => void }) {
  const [ex, setEx] = useState<{ name: string; gifKey?: string }>({ name: "" });
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const keys = exerciseNoteKeys(ex);
  const save = async () => {
    if (!keys.length || !notes.trim()) return;
    setBusy(true);
    try {
      await saveExerciseDefault(coachId, { ex, notes });
      toast.success(`Observação padrão de "${ex.name.trim()}" salva. Para gravar o áudio, use o botão na lista.`);
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 space-y-2" data-testid="new-default">
      <ExercisePickerInput value={ex.name} gifKey={ex.gifKey} onChange={(p) => setEx({ name: p.name, gifKey: p.gifKey })} placeholder="Exercício (ex.: Mobilidade de quadril)" />
      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observação que vem pronta para qualquer aluno" className="min-h-[60px] text-base md:text-sm" aria-label="Observação padrão" />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={onDone} disabled={busy}>Cancelar</Button>
        <Button type="button" size="sm" className="h-7 text-xs" onClick={() => void save()} disabled={busy || !keys.length || !notes.trim() || notes.trim().length > EXERCISE_NOTE_MAX}>Salvar</Button>
      </div>
    </div>
  );
}

export function ExerciseDefaultsDialog({ open, onOpenChange, coachId }: { open: boolean; onOpenChange: (v: boolean) => void; coachId: string | null }) {
  const { data } = useExerciseNotes(coachId);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const groups = useMemo(() => groupExerciseDefaults(data), [data]);
  const shown = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return groups;
    return groups.filter((g) => norm(`${g.name ?? ""} ${g.notes ?? ""}`).includes(t) || g.keys.some((k) => k.includes(toExerciseKey(q.trim()))));
  }, [groups, q]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto" data-testid="exercise-defaults-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BookmarkCheck className="w-4 h-4 text-primary" aria-hidden="true" /> Minhas observações padrão</DialogTitle>
          <DialogDescription>
            Observação e áudio que vêm prontos quando você adiciona o exercício para qualquer aluno. Mudar aqui vale para os próximos treinos; para os atuais, use "Aplicar aos treinos ativos".
          </DialogDescription>
        </DialogHeader>
        {!coachId ? null : (
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar exercício ou texto" className="pl-8 h-9 text-base md:text-sm" aria-label="Buscar observação padrão" />
              </div>
              {!adding && (
                <Button type="button" size="sm" variant="outline" className="h-9 gap-1" onClick={() => setAdding(true)} data-testid="new-default-open">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Nova
                </Button>
              )}
            </div>
            {adding && <NewDefault coachId={coachId} onDone={() => setAdding(false)} />}
            {groups.length === 0 && !adding && (
              <p className="text-sm text-muted-foreground py-6 text-center">
                Nenhuma ainda. No treino de um aluno, escreva a Obs do exercício e clique no marcador dentro do campo — ou use "Nova".
              </p>
            )}
            {groups.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Nada encontrado para "{q}".</p>}
            <ul className="space-y-2">
              {shown.map((g) => <DefaultRow key={g.id} coachId={coachId} group={g} />)}
            </ul>
            {groups.length > 0 && <p className="text-[11px] text-muted-foreground text-center">{groups.length} exercício{groups.length > 1 ? "s" : ""} com padrão</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ExerciseDefaultsDialog;
