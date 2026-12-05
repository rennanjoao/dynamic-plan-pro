/**
 * Nota privada do coach sobre o aluno, no topo do painel de treino e dieta
 * (logo abaixo da faixa do aluno). Serve para lembrar do que importa quando
 * o coach abrir o aluno de novo ("hérnia L4-L5", "ansiosa com a balança",
 * "volta de viagem dia 12"). O aluno nunca vê.
 *
 * Com o modo privacidade ligado (gravação de tela), o texto fica borrado.
 */
import { useEffect, useRef, useState } from "react";
import { Lock, Pencil, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Private, usePrivacyMode } from "@/components/coach/PrivacyMode";
import { cn } from "@/lib/utils";
import { STUDENT_NOTE_MAX, useSaveStudentPrivateNote, useStudentPrivateNote } from "@/hooks/useStudentPrivateNote";

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "";

export function StudentPrivateNote({ coachId, studentId }: { coachId: string | null; studentId: string }) {
  const { data: note, isLoading } = useStudentPrivateNote(coachId, studentId);
  const save = useSaveStudentPrivateNote(coachId, studentId);
  const { privacy } = usePrivacyMode();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (editing) areaRef.current?.focus(); }, [editing]);
  // Trocou de aluno (fila "Próximo aluno"): fecha a edição.
  useEffect(() => { setEditing(false); setExpanded(false); }, [studentId]);

  if (!coachId || isLoading) return null;

  const text = note?.notes ?? "";
  const startEdit = () => { setDraft(text); setEditing(true); };
  const submit = (value = draft) => {
    const next = value.trim();
    if (next === text.trim()) { setEditing(false); return; }
    const previous = text;
    save.mutate(next, {
      onSuccess: () => {
        setEditing(false);
        toast.success(next ? "Nota privada salva. Só você vê." : "Nota privada apagada.", {
          action: { label: "Desfazer", onClick: () => save.mutate(previous) },
        });
      },
      onError: (e) => toast.error(e instanceof Error && e.message ? e.message : "Não foi possível salvar a nota."),
    });
  };

  if (editing) {
    return (
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-2.5 space-y-2" data-testid="student-private-note-editor">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Nota privada sobre o aluno · só você vê
        </p>
        <Textarea
          ref={areaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, STUDENT_NOTE_MAX))}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.preventDefault(); setEditing(false); }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
          }}
          placeholder="Ex.: hérnia L4-L5, evitar carga axial pesada. Ansiosa com a balança: falar de medidas. Viaja dia 12."
          className="min-h-[84px] text-base md:text-sm bg-background"
          aria-label="Nota privada sobre o aluno"
          data-testid="student-private-note-input"
        />
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground tabular-nums">{draft.length}/{STUDENT_NOTE_MAX}</span>
          {text && (
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1 text-destructive hover:text-destructive" onClick={() => submit("")} disabled={save.isPending}>
              <Trash2 className="w-3 h-3" aria-hidden="true" /> Apagar
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)} disabled={save.isPending}>Cancelar</Button>
            <Button type="button" size="sm" className="h-7 text-xs" onClick={() => submit()} disabled={save.isPending} data-testid="student-private-note-save">
              {save.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!text) {
    return (
      <button
        type="button"
        onClick={startEdit}
        className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-border/70 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:border-amber-500/50 transition-colors"
        data-testid="student-private-note-add"
      >
        <StickyNote className="w-3.5 h-3.5" aria-hidden="true" /> Nota privada sobre o aluno <span className="opacity-70">(só você vê)</span>
      </button>
    );
  }

  const long = text.length > 180 || text.split("\n").length > 3;
  return (
    <div
      className="group rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 motion-safe:animate-in motion-safe:fade-in-0"
      data-testid="student-private-note"
    >
      <div className="flex items-start gap-2">
        <StickyNote className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            Nota privada · só você vê{note?.updatedAt && <span className="font-normal opacity-80"> · {fmt(note.updatedAt)}</span>}
          </p>
          <Private as="p" className={cn("text-sm whitespace-pre-wrap break-words text-foreground", !expanded && long && "line-clamp-3")}>
            {text}
          </Private>
          {long && !privacy && (
            <button type="button" onClick={() => setExpanded((v) => !v)} className="text-[11px] text-primary hover:underline underline-offset-2">
              {expanded ? "ver menos" : "ver tudo"}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={startEdit}
          className="shrink-0 inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Editar nota privada"
          title="Editar nota privada"
          data-testid="student-private-note-edit"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default StudentPrivateNote;
