import type { ExerciseFlagTone } from "@/lib/exerciseFlags";

/**
 * Classes de cada cor de nível (RIR 2 verde, RIR 1 laranja, RIR 0 vermelho), compartilhadas pelo selo da
 * aluna e pelo editor do coach. Ficam em strings literais para o Tailwind enxergá-las.
 */
export const FLAG_TONE: Record<ExerciseFlagTone, { chip: string; dot: string; box: string; title: string }> = {
  green: {
    chip: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    dot: "bg-emerald-500",
    box: "border-emerald-500 bg-emerald-500/10",
    title: "text-emerald-400",
  },
  orange: {
    chip: "border-orange-500/40 bg-orange-500/10 text-orange-400",
    dot: "bg-orange-500",
    box: "border-orange-500 bg-orange-500/10",
    title: "text-orange-400",
  },
  red: {
    chip: "border-red-500/40 bg-red-500/10 text-red-400",
    dot: "bg-red-500",
    box: "border-red-500 bg-red-500/10",
    title: "text-red-400",
  },
};
