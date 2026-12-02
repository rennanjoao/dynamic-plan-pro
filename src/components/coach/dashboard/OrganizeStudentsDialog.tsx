/**
 * OrganizeStudentsDialog — o coach arrasta os alunos na ordem que quiser.
 * Salva em coach_students.sort_order (RPC set_student_order) e a lista do
 * painel passa a usar "Minha ordem".
 */
import { useEffect, useState } from "react";
import { ArrowDownAZ, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { sb } from "@/integrations/supabase/untyped";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SortableList } from "./SortableList";

interface Item { id: string; name: string }

export function OrganizeStudentsDialog({
  open, onOpenChange, students, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Alunos ativos já na ordem atual. */
  students: Item[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<Item[]>(students);
  const [saving, setSaving] = useState(false);

  // Recomeça da ordem salva sempre que abre.
  useEffect(() => { if (open) setItems(students); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortByName = () => setItems((prev) => [...prev].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));

  const save = async () => {
    setSaving(true);
    const { error } = await sb.rpc("set_student_order", { p_student_ids: items.map((i) => i.id) });
    setSaving(false);
    if (error) { toast.error("Não foi possível salvar a ordem."); return; }
    toast.success("Ordem salva. A lista agora segue a sua ordem.");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] max-h-[92dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Organizar alunos</DialogTitle>
          <DialogDescription>Arraste pela alça (⋮⋮) para colocar os alunos na ordem que preferir.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs" onClick={sortByName}>
            <ArrowDownAZ className="w-3.5 h-3.5" /> Ordenar por nome
          </Button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum aluno ativo.</p>
          ) : (
            <SortableList
              items={items}
              getId={(i) => i.id}
              getLabel={(i) => i.name}
              onReorder={setItems}
              renderItem={(i) => {
                const pos = items.indexOf(i) + 1;
                return (
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <span className="w-6 text-right text-[11px] tabular-nums text-muted-foreground">{pos}</span>
                    <span className="text-sm font-medium truncate">{i.name}</span>
                  </div>
                );
              }}
            />
          )}
        </div>
        <Button onClick={save} disabled={saving || items.length === 0} className="w-full">
          {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Salvar ordem
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export default OrganizeStudentsDialog;
