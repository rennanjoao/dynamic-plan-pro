/**
 * "Senti dor" em qualquer exercício: onde + quanto, e o aviso vai na hora para
 * o treinador (antes só dava para contar no fim do treino ou no check-in).
 */
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PAIN_REGIONS, type PainLevel, type PainReport } from "@/lib/painReport";

interface Props {
  exerciseName: string;
  /** Avisos já enviados para este exercício neste treino. */
  reported: PainReport[];
  onReport: (report: PainReport) => void;
}

export default function PainReportButton({ exerciseName, reported, onReport }: Props) {
  const [open, setOpen] = useState(false);
  const [region, setRegion] = useState("");

  const send = (level: PainLevel) => {
    onReport({ exercise: exerciseName, region, level });
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        data-testid="pain-button"
        onClick={() => { setRegion(""); setOpen(true); }}
        className="w-full flex items-center justify-center gap-2 h-11 rounded-2xl border border-red-500/30 text-red-300 text-xs font-black uppercase tracking-wider active:scale-95 transition-all"
      >
        <AlertTriangle className="w-4 h-4" />
        {reported.length ? `Dor avisada: ${reported.map((r) => r.region.toLowerCase()).join(", ")} ✓` : "Senti dor"}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm bg-neutral-950 border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-black italic uppercase">Onde doeu?</DialogTitle>
            <DialogDescription className="text-xs text-white/60">{exerciseName}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2">
            {PAIN_REGIONS.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={region === name}
                onClick={() => setRegion(name)}
                className={`h-12 rounded-2xl border-2 text-xs font-bold transition-all active:scale-95 ${region === name ? "border-primary bg-primary/15 text-primary" : "border-white/10 bg-white/5 text-white/80"}`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!region} onClick={() => send("leve")} className="h-14 rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 text-amber-300 text-sm font-black uppercase disabled:opacity-40">
              Incômodo leve
            </button>
            <button type="button" disabled={!region} onClick={() => send("forte")} className="h-14 rounded-2xl border-2 border-red-500/70 bg-red-500/15 text-red-300 text-sm font-black uppercase disabled:opacity-40">
              Dor forte
            </button>
          </div>
          <p className="text-[11px] text-white/60">Dor forte ou em pontada: pare este exercício.</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
