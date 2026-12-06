// src/components/student/LoadProgressionGuide.tsx
// "Como subir a carga" (passos + exemplo visual + regras de segurança).
// Usado na aba "Como subir a carga" do guia de periodização e no guia
// "Como ler o seu treino" (alunos sem periodização).
import { ArrowDown, CheckCircle2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { RepMeter } from "@/components/student/GuideParts";
import { LOAD_SECTION } from "@/lib/periodizationCopy";

const TIMELINE_TONE: Record<"hold" | "top" | "up", { box: string; bar: string }> = {
  hold: { box: "border-border bg-muted/30", bar: "bg-primary" },
  top: { box: "border-emerald-500/40 bg-emerald-500/10", bar: "bg-emerald-500" },
  up: { box: "border-orange-500/40 bg-orange-500/10", bar: "bg-orange-500" },
};

/** Treino 1 → Treino 4: o "dente de serra" da progressão, em cartões. */
function ProgressionTimeline() {
  const ex = LOAD_SECTION.example;
  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div>
        <p className="text-sm font-bold leading-tight">{ex.title}</p>
        <p className="text-[11px] text-muted-foreground">{ex.subtitle}</p>
      </div>
      <ol className="space-y-1">
        {ex.steps.map((s, i) => {
          const tone = TIMELINE_TONE[s.tone];
          return (
            <li key={s.label}>
              <div className="grid grid-cols-[3.25rem_1fr] items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase leading-tight text-muted-foreground">{s.label}</span>
                <div className={cn("space-y-1.5 rounded-lg border p-2", tone.box)}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black leading-none">{s.load}</span>
                    {s.badge && (
                      <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[11px] font-bold uppercase">
                        {s.badge}
                      </span>
                    )}
                  </div>
                  <RepMeter filled={s.reps} total={ex.total} rangeStart={ex.rangeStart} barClass={tone.bar} />
                  <p className="text-[11px] font-semibold leading-tight text-foreground/90">{s.note}</p>
                </div>
              </div>
              {i < ex.steps.length - 1 && (
                <ArrowDown className="ml-[1.4rem] mt-1 h-3 w-3 text-muted-foreground" aria-hidden />
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-[11px] text-muted-foreground">
        Os quadradinhos mostram as repetições da última série; os contornados são a faixa da ficha ({ex.rangeStart} a {ex.total}).
      </p>
    </div>
  );
}

export function StrengthProgression() {
  return (
    <div className="space-y-4 pb-1">
      <ol className="space-y-3">
        {LOAD_SECTION.strengthSteps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">
              {i + 1}
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-bold leading-tight">{s.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{s.text}</p>
              {s.emphasis && <p className="text-xs font-bold leading-relaxed text-foreground">{s.emphasis}</p>}
            </div>
          </li>
        ))}
      </ol>

      <ProgressionTimeline />

      <div className="space-y-1.5">
        <h4 className="flex items-center gap-1.5 text-xs font-bold">
          <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden /> {LOAD_SECTION.safetyTitle}
        </h4>
        <ul className="space-y-1.5">
          {LOAD_SECTION.safetyRules.map((r) => (
            <li key={r} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <CheckCircle2 className="mt-0.5 w-3.5 h-3.5 shrink-0 text-primary" aria-hidden />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
