import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Search, Mail, CheckCircle2, Check, LayoutGrid, List, Maximize2, X } from "lucide-react";
import { listAllLibraryExercises } from "@/lib/exerciseLibrary";
import { MUSCLE_GROUP_LABELS, MUSCLE_GROUP_OPTIONS, type MuscleGroup } from "@/lib/muscleGroupClassifier";
import { toExerciseKey } from "@/lib/workoutTypes";
import { cn } from "@/lib/utils";

export interface LibraryPickItem {
  key: string;
  displayName: string;
  url: string;
  /** Grupo muscular principal (do cadastro ou pelo nome), para o filtro. */
  primaryMuscleGroup?: MuscleGroup | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Chamado com os itens selecionados ao confirmar. O diálogo se fecha e limpa a seleção sozinho. */
  onConfirm: (items: LibraryPickItem[]) => void;
  /** gifKeys já presentes no bloco de treino atual — só para indicação visual, não bloqueia reseleção. */
  existingKeys?: string[];
  /** Rótulo do bloco de treino (ex.: "Treino A"), usado no título para dar contexto. */
  dayLabel?: string;
}

const ADMIN_REPORT_EMAIL = "admin@eliteprimehub.com.br";
const VIEW_KEY = "coach_library_view";
const PAGE = 40;

export function CoachExerciseLibraryDialog({
  open, onOpenChange, onConfirm, existingKeys, dayLabel,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [all, setAll] = useState<LibraryPickItem[]>([]);
  const [query, setQuery] = useState("");
  // Filtro por musculatura (só o grupo principal: "Glúteo" mostra o que é de glúteo).
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [selected, setSelected] = useState<Map<string, LibraryPickItem>>(new Map());
  // Grade com GIFs grandes (padrão) ou lista compacta; lembra a escolha do coach.
  const [view, setView] = useState<"grid" | "list">(() => {
    try { return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const [zoom, setZoom] = useState<LibraryPickItem | null>(null);
  // Mostra aos poucos (muitos GIFs animados de uma vez pesam no celular).
  const [limit, setLimit] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    listAllLibraryExercises()
      .then((items) => { if (alive) setAll(items); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open]);

  // Reseta busca e seleção sempre que o diálogo é reaberto — evita carregar
  // seleção de uma sessão anterior de forma confusa.
  useEffect(() => {
    if (open) { setQuery(""); setSelected(new Map()); setGroup("all"); setZoom(null); }
  }, [open]);

  const changeView = (v: "grid" | "list") => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* sem localStorage */ }
  };

  // Quantos exercícios por grupo (só aparecem os grupos que têm exercício).
  const groupCounts = useMemo(() => {
    const m = new Map<MuscleGroup, number>();
    all.forEach((i) => { if (i.primaryMuscleGroup) m.set(i.primaryMuscleGroup, (m.get(i.primaryMuscleGroup) ?? 0) + 1); });
    return m;
  }, [all]);

  const filtered = useMemo(() => {
    const byGroup = group === "all" ? all : all.filter((i) => i.primaryMuscleGroup === group);
    const q = query.trim();
    if (!q) return byGroup;
    const needle = toExerciseKey(q);
    return byGroup.filter((item) => toExerciseKey(item.displayName).includes(needle) || toExerciseKey(item.key).includes(needle));
  }, [all, query, group]);

  useEffect(() => { setLimit(PAGE); }, [query, group, view]);
  const shown = filtered.slice(0, limit);
  const hasMore = filtered.length > shown.length;

  // Rolou até o fim: carrega mais.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setLimit((l) => l + PAGE);
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, shown.length]);

  const existingSet = useMemo(() => new Set(existingKeys ?? []), [existingKeys]);

  const toggle = (item: LibraryPickItem) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(item.key)) next.delete(item.key);
      else next.set(item.key, item);
      return next;
    });
  };

  const handleConfirm = () => {
    if (selected.size === 0) return;
    onConfirm([...selected.values()]);
    onOpenChange(false);
  };

  const mailtoHref = `mailto:${ADMIN_REPORT_EMAIL}?subject=${encodeURIComponent(
    "Exercício faltando na biblioteca",
  )}&body=${encodeURIComponent(
    `Olá! Não encontrei o seguinte exercício na biblioteca:\n\nNome sugerido: ${query || "(descreva aqui)"}\n\nObrigado!`,
  )}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-1rem)] sm:max-w-[min(1100px,calc(100vw-2rem))] h-[92vh] sm:h-[88vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-4 pb-2">
          <DialogTitle className="text-base">
            Biblioteca de exercícios{dayLabel ? ` — ${dayLabel}` : ""}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Toque nos exercícios para marcar vários e adicione de uma vez. A lupa abre o GIF grande.
          </DialogDescription>
        </DialogHeader>

        <div className="px-4 pb-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar exercício…"
                className="h-9 text-base md:text-sm pl-8"
                autoFocus
              />
            </div>
            <div className="flex rounded-md border border-border/60 p-0.5 shrink-0" role="radiogroup" aria-label="Modo de exibição">
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  aria-label={v === "grid" ? "Grade com GIFs grandes" : "Lista compacta"}
                  title={v === "grid" ? "Grade com GIFs grandes" : "Lista compacta"}
                  onClick={() => changeView(v)}
                  className={cn("inline-flex h-8 w-8 items-center justify-center rounded", view === v ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}
                  data-testid={`library-view-${v}`}
                >
                  {v === "grid" ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>
          {groupCounts.size > 0 && (
            <div
              className="mt-2 flex gap-1.5 pb-1 overflow-x-auto sm:flex-wrap"
              role="radiogroup"
              aria-label="Filtrar por musculatura"
              data-testid="library-muscle-filter"
            >
              {(["all", ...MUSCLE_GROUP_OPTIONS.filter((g) => groupCounts.has(g))] as const).map((g) => {
                const on = group === g;
                return (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setGroup(g)}
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-1 text-xs transition-colors",
                      on ? "border-primary bg-primary/10 text-primary font-semibold" : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                    data-testid={`muscle-chip-${g}`}
                  >
                    {g === "all" ? "Todos" : MUSCLE_GROUP_LABELS[g]}
                    {g !== "all" && <span className="ml-1 opacity-60 tabular-nums">{groupCounts.get(g)}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 min-h-[240px]" data-testid="library-results">
          {loading ? (
            view === "grid" ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-2" aria-hidden="true">
                {Array.from({ length: 10 }).map((_, i) => <div key={i} className="rounded-xl bg-muted/40 aspect-[4/5] animate-pulse" />)}
              </div>
            ) : (
              <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            )
          ) : filtered.length === 0 ? (
            <p className="text-center text-xs text-muted-foreground py-10">
              Nenhum exercício encontrado{query ? ` para "${query}"` : ""}{group !== "all" ? ` em ${MUSCLE_GROUP_LABELS[group]}` : ""}.
            </p>
          ) : view === "grid" ? (
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-2">
              {shown.map((item) => {
                const isSelected = selected.has(item.key);
                const alreadyInBlock = existingSet.has(item.key);
                return (
                  <li key={item.key} className="relative">
                    <button
                      type="button"
                      onClick={() => toggle(item)}
                      aria-pressed={isSelected}
                      className={cn(
                        "group w-full overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected ? "border-primary ring-2 ring-primary/40" : "border-border/50 hover:border-primary/40",
                      )}
                      data-testid="library-card"
                    >
                      <span className="block aspect-square bg-white">
                        <img src={item.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                      </span>
                      <span className={cn("block px-2 py-1.5 text-xs font-medium leading-snug line-clamp-2 min-h-[2.6rem]", isSelected && "text-primary")}>
                        {item.displayName}
                      </span>
                    </button>
                    <span
                      className={cn(
                        "pointer-events-none absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow",
                        isSelected ? "border-primary bg-primary text-primary-foreground" : "border-white/80 bg-black/30",
                      )}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom(item)}
                      className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={`Ver maior: ${item.displayName}`}
                      title="Ver maior"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    {alreadyInBlock && (
                      <span className="pointer-events-none absolute left-1.5 bottom-[3.2rem] rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> já no treino
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="space-y-1 pb-2">
              {shown.map((item) => {
                const isSelected = selected.has(item.key);
                const alreadyInBlock = existingSet.has(item.key);
                return (
                  <li key={item.key} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggle(item)}
                      className={cn(
                        "flex-1 flex items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left min-w-0",
                        isSelected ? "border-primary bg-primary/5" : "border-border/50 hover:bg-muted/40",
                      )}
                    >
                      <Checkbox checked={isSelected} onCheckedChange={() => toggle(item)} className="shrink-0" />
                      <img src={item.url} alt="" loading="lazy" className="w-16 h-16 rounded object-contain bg-white shrink-0" />
                      <span className="flex-1 min-w-0 text-sm truncate">{item.displayName}</span>
                      {alreadyInBlock && (
                        <span title="Já está neste treino" className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3" /> já add.
                        </span>
                      )}
                    </button>
                    <button type="button" onClick={() => setZoom(item)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-primary" aria-label={`Ver maior: ${item.displayName}`}>
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!loading && hasMore && (
            <div ref={sentinel} className="flex justify-center py-3">
              <Button type="button" variant="ghost" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                Mostrar mais ({filtered.length - shown.length})
              </Button>
            </div>
          )}
        </div>

        {zoom && (
          <div className="absolute inset-0 z-20 flex flex-col bg-background/95 backdrop-blur-sm p-4" role="dialog" aria-label={zoom.displayName} data-testid="library-zoom">
            <div className="flex items-center gap-2">
              <p className="flex-1 font-semibold truncate">{zoom.displayName}</p>
              <Button type="button" variant="ghost" size="icon" onClick={() => setZoom(null)} aria-label="Fechar"><X className="w-4 h-4" /></Button>
            </div>
            <div className="flex-1 min-h-0 my-3 flex items-center justify-center rounded-xl bg-white">
              <img src={zoom.url} alt={`Execução: ${zoom.displayName}`} className="max-h-full max-w-full object-contain" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setZoom(null)}>Voltar</Button>
              <Button type="button" onClick={() => { toggle(zoom); setZoom(null); }} data-testid="library-zoom-toggle">
                {selected.has(zoom.key) ? "Desmarcar" : "Marcar este exercício"}
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="p-3 sm:p-4 pt-3 border-t border-border/40 gap-2 flex-col sm:flex-row sm:items-center">
          {selected.size > 0 ? (
            <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto pb-0.5" data-testid="library-selected-tray">
              {[...selected.values()].map((it) => (
                <span key={it.key} className="shrink-0 inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/5 pl-0.5 pr-1 py-0.5 text-[11px]">
                  <img src={it.url} alt="" className="h-6 w-6 rounded-full object-cover bg-white" />
                  <span className="max-w-[140px] truncate">{it.displayName}</span>
                  <button type="button" onClick={() => toggle(it)} className="text-muted-foreground hover:text-foreground" aria-label={`Tirar ${it.displayName}`}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          ) : (
            <a
              href={mailtoHref}
              className="text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2 flex items-center gap-1 mr-auto"
            >
              <Mail className="w-3 h-3" /> Faltou algum exercício? Pedir ao Admin
            </a>
          )}
          <Button onClick={handleConfirm} disabled={selected.size === 0} size="sm" className="h-9 shrink-0">
            Adicionar {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
