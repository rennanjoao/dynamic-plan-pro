/**
 * FoodmapsDialog.tsx — Guia FODMAPs para o aluno, com foco em tolerância e
 * estufamento: menor carga / atenção à porção / maior fermentação.
 * Conteúdo revisado pelo Rennan (06/12/2026), conferido com a lógica da
 * tabela FODMAP da Monash (cozinhar não tira frutanos de cebola e alho;
 * frutanos não passam para o óleo; couve-flor tem manitol mesmo em pouca qtd).
 */
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FodmapItem { name: string; note?: string }
export interface FodmapGroup { id: string; title: string; subtitle: string; tone: string; items: FodmapItem[]; footer?: string }

export const FODMAP_GENERAL_RULE =
  "Mesmo nas opções com menos FODMAP, a resposta do intestino varia de pessoa para pessoa. Se houver estufamento, gases ou desconforto, reduza a quantidade ou pause o item para observar a sua tolerância.";

export const FODMAP_GROUPS: FodmapGroup[] = [
  {
    id: "low",
    title: "✅ Menor carga de FODMAP",
    subtitle: "Em porções usuais",
    tone: "border-emerald-500/40 bg-emerald-500/5 [&_h5]:text-emerald-500",
    items: [
      { name: "Folhosos", note: "alface, rúcula, agrião, espinafre" },
      { name: "Vegetais", note: "pepino, cenoura, chuchu, vagem" },
    ],
    footer: "Costumam ser bem tolerados, mas o volume total da refeição também influencia o estufamento.",
  },
  {
    id: "dose",
    title: "⚠️ Atenção à porção ou à parte do vegetal",
    subtitle: "Depende da quantidade",
    tone: "border-amber-500/40 bg-amber-500/5 [&_h5]:text-amber-500",
    items: [
      { name: "Brócolis", note: "prefira os floretes, em porção moderada. O talo e volumes maiores concentram mais frutose." },
      { name: "Abobrinha", note: "controle a porção. Em quantidade maior, aumentam os frutanos." },
      { name: "Tomate", note: "observe a porção. O tomate-cereja em grande volume pesa mais que o tomate comum em porção moderada." },
      { name: "Beterraba", note: "em porção pequena costuma ser tolerada. Em volume maior, concentra frutanos e GOS." },
    ],
  },
  {
    id: "high",
    title: "❌ Maior potencial de fermentação",
    subtitle: "Restringir ou testar com cautela",
    tone: "border-rose-500/40 bg-rose-500/5 [&_h5]:text-rose-500",
    items: [
      { name: "Cebola, crua ou cozida", note: "forte fonte de frutanos, mesmo em pouca quantidade." },
      { name: "Alho, inclusive dourado", note: "os frutanos continuam no alho. Para dar sabor, use óleo aromatizado com alho (retire os pedaços) ou a parte verde da cebolinha." },
      { name: "Couve-flor", note: "rica em manitol (poliol), mesmo em porções pequenas." },
      { name: "Feijão em grande volume", note: "rico em GOS, com fermentação alta. Reduza a porção se gerar desconforto." },
      { name: "Laticínios com lactose", note: "podem causar desconforto em quem tolera menos lactose. As versões sem lactose costumam ir bem." },
    ],
  },
];

interface Props { trigger?: React.ReactNode }

export default function FoodmapsDialog({ trigger }: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="gap-1.5">
            <Leaf className="w-3.5 h-3.5" /> FODMAPs
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>🥬 Guia FODMAPs</DialogTitle>
          <DialogDescription className="text-xs">Foco em tolerância e estufamento</DialogDescription>
        </DialogHeader>
        <p className="text-xs leading-relaxed rounded-lg border border-border/60 bg-muted/30 p-3" data-testid="fodmap-rule">
          {FODMAP_GENERAL_RULE}
        </p>
        <div className="space-y-3 mt-1">
          {FODMAP_GROUPS.map((g) => (
            <section key={g.id} className={cn("border rounded-lg p-3", g.tone)} data-testid={`fodmap-group-${g.id}`}>
              <h5 className="text-sm font-bold">{g.title}</h5>
              <p className="text-[11px] text-muted-foreground mb-2">{g.subtitle}</p>
              <ul className="space-y-1.5 text-xs text-foreground/90">
                {g.items.map((i) => (
                  <li key={i.name} className="leading-snug">
                    • <b className="font-semibold text-foreground">{i.name}</b>{i.note ? <>: {i.note}</> : null}
                  </li>
                ))}
              </ul>
              {g.footer && <p className="mt-2 text-[11px] text-muted-foreground italic">{g.footer}</p>}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
