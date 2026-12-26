/**
 * Dados fictícios do Preview do novo dashboard. Nada aqui lê ou grava no banco.
 */
export type Carb = "high" | "base" | "off";
export type Letter = "A" | "B" | "C";

export const CARB_TEXT: Record<Carb, string> = { high: "Carbo alto", base: "Carbo base", off: "Carbo baixo" };
export const KCAL: Record<Carb, string> = { high: "1.840 kcal", base: "1.720 kcal", off: "1.590 kcal" };

export const WORKOUTS: Record<Letter, { focus: string; meta: string; exercises: [string, string][] }> = {
  A: {
    focus: "Peito, ombro e tríceps", meta: "6 exercícios, cerca de 50 min",
    exercises: [["Supino inclinado com halteres", "4x10-12"], ["Desenvolvimento sentado", "4x8"], ["Crucifixo na máquina", "3x15-17"], ["Elevação lateral", "3x10-12"], ["Tríceps na corda", "3x10-12"], ["Tríceps francês", "3x8"]],
  },
  B: {
    focus: "Costas e bíceps", meta: "7 exercícios, cerca de 55 min",
    exercises: [["Puxada aberta", "4x10-12"], ["Remada baixa", "4x8"], ["Remada unilateral", "3x10-12"], ["Pulldown com corda", "3x15-17"], ["Rosca direta", "3x10-12"], ["Rosca martelo", "3x8"], ["Prancha", "3x40s"]],
  },
  C: {
    focus: "Pernas e glúteos", meta: "7 exercícios, cerca de 60 min",
    exercises: [["Agachamento livre", "4x8"], ["Leg press", "4x10-12"], ["Elevação pélvica", "4x10-12"], ["Stiff", "3x8"], ["Cadeira extensora", "3x15-17"], ["Cadeira abdutora", "3x15-17"], ["Panturrilha em pé", "4x15-17"]],
  },
};

export interface Meal { time: string; name: string; food: string; trainingOnly?: boolean }
export const MEALS: Meal[] = [
  { time: "07:00", name: "Café da manhã", food: "Ovos, pão integral e mamão" },
  { time: "10:00", name: "Lanche", food: "Iogurte, banana e aveia" },
  { time: "12:30", name: "Almoço", food: "Arroz, feijão, frango e salada" },
  { time: "16:00", name: "Antes do treino", food: "Tapioca com queijo", trainingOnly: true },
  { time: "20:00", name: "Jantar", food: "Batata, peixe e legumes" },
];

export interface DayPlan { date: Date; letter: Letter | null; carb: Carb; done: boolean; isToday: boolean }

/** Semana de segunda a domingo; o cenário decide se hoje é treino ou descanso. */
export function buildWeek(today: Date, mode: "training" | "rest"): DayPlan[] {
  const pattern: [Letter | null, Carb][] = [["A", "base"], ["B", "base"], [null, "off"], ["C", "high"], ["A", "base"], ["B", "high"], [null, "off"]];
  const todayIdx = (today.getDay() + 6) % 7;
  return pattern.map(([planned, plannedCarb], i) => {
    const isToday = i === todayIdx;
    let letter = planned;
    let carb = plannedCarb;
    if (isToday && mode === "rest") { letter = null; carb = "off"; }
    if (isToday && mode === "training" && !letter) { letter = "B"; carb = "high"; }
    const date = new Date(today);
    date.setDate(today.getDate() + (i - todayIdx));
    return { date, letter, carb, done: i < todayIdx && !!letter && i !== 1, isToday };
  });
}

export type AlunaScenario = "training" | "rest" | "late" | "billing" | "empty" | "loading";
export const ALUNA_SCENARIOS: { id: AlunaScenario; label: string }[] = [
  { id: "training", label: "Dia de treino" },
  { id: "rest", label: "Dia de descanso" },
  { id: "late", label: "Check-in atrasado" },
  { id: "billing", label: "Mensalidade vencendo" },
  { id: "empty", label: "Sem protocolo ainda" },
  { id: "loading", label: "Carregando" },
];

export type CoachStatus = "ok" | "attention" | "overdue";
export interface CoachStudent {
  id: string; name: string; goal: string;
  checkinDays: number | null; nextInDays: number | null;
  weight: number | null; delta: number | null;
  status: CoachStatus;
}

export const STUDENTS: CoachStudent[] = [
  { id: "julia", name: "Júlia M.", goal: "Hipertrofia", checkinDays: 1, nextInDays: 13, weight: 61.4, delta: 0.3, status: "attention" },
  { id: "renata", name: "Renata F.", goal: "Emagrecimento", checkinDays: 2, nextInDays: 12, weight: 72.1, delta: -0.9, status: "attention" },
  { id: "bruno", name: "Bruno S.", goal: "Recomposição", checkinDays: 1, nextInDays: 13, weight: 84.0, delta: -0.4, status: "attention" },
  { id: "marina", name: "Marina T.", goal: "Emagrecimento", checkinDays: 20, nextInDays: -6, weight: 58.0, delta: -0.8, status: "overdue" },
  { id: "tais", name: "Taís P.", goal: "Hipertrofia", checkinDays: 17, nextInDays: -3, weight: 55.2, delta: 0.1, status: "overdue" },
  { id: "carla", name: "Carla V.", goal: "Manutenção", checkinDays: null, nextInDays: null, weight: null, delta: null, status: "attention" },
  { id: "paula", name: "Paula R.", goal: "Emagrecimento", checkinDays: 4, nextInDays: 10, weight: 66.3, delta: -0.6, status: "ok" },
  { id: "ana", name: "Ana L.", goal: "Hipertrofia", checkinDays: 6, nextInDays: 8, weight: 52.8, delta: 0.4, status: "ok" },
  { id: "diego", name: "Diego A.", goal: "Hipertrofia", checkinDays: 7, nextInDays: 7, weight: 78.5, delta: 0.2, status: "ok" },
  { id: "luana", name: "Luana C.", goal: "Recomposição", checkinDays: 9, nextInDays: 5, weight: 63.0, delta: -0.2, status: "ok" },
  { id: "sofia", name: "Sofia N.", goal: "Emagrecimento", checkinDays: 10, nextInDays: 4, weight: 69.7, delta: -0.5, status: "ok" },
  { id: "bia", name: "Beatriz O.", goal: "Manutenção", checkinDays: 12, nextInDays: 2, weight: 57.9, delta: 0.0, status: "ok" },
];

export type QueueKind = "pain" | "reply" | "new" | "overdue";
export interface QueueItem {
  id: string; studentId: string; kind: QueueKind; reason: string; age: string;
  checkin?: { sleep: string; energy: string; adherence: string; comment: string };
}

export const QUEUE: QueueItem[] = [
  { id: "q1", studentId: "julia", kind: "pain", reason: "Relatou dor no joelho no agachamento", age: "há 1 dia",
    checkin: { sleep: "6 h", energy: "Média", adherence: "85%", comment: "Senti o joelho direito na descida do agachamento, na terceira série." } },
  { id: "q2", studentId: "renata", kind: "reply", reason: "Enviou check-in e espera sua resposta", age: "há 2 dias",
    checkin: { sleep: "7 h", energy: "Boa", adherence: "90%", comment: "Consegui fazer todos os treinos. Fome no fim da tarde." } },
  { id: "q3", studentId: "bruno", kind: "reply", reason: "Enviou check-in e espera sua resposta", age: "há 1 dia",
    checkin: { sleep: "5 h", energy: "Baixa", adherence: "70%", comment: "Semana corrida no trabalho, perdi um treino." } },
  { id: "q4", studentId: "carla", kind: "new", reason: "Anamnese enviada, ainda sem protocolo", age: "ontem" },
  { id: "q5", studentId: "marina", kind: "overdue", reason: "20 dias sem check-in", age: "6 dias de atraso" },
  { id: "q6", studentId: "tais", kind: "overdue", reason: "17 dias sem check-in", age: "3 dias de atraso" },
];

export const initials = (name: string) => name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
export const kg = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;
export const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 1 })}`;
