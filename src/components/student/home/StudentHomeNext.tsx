/**
 * Nova tela inicial da aluna (desenho aprovado no Preview).
 *
 * Só organiza e mostra: consultas, gravações e avisos continuam na StudentArea,
 * que entrega tudo pronto. Assim as duas versões nunca divergem nas regras.
 */
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen, CalendarCheck, Check, ChevronRight, Dumbbell, FileEdit, Flame, Handshake, LineChart,
  LogOut, Play, ShoppingBasket, TrendingUp, User, Utensils,
} from "lucide-react";
import { buildWeekStrip, CARB_LABEL } from "@/lib/weekCycle";
import { localDateKey } from "@/lib/dateOnly";
import { nextMeal, weekDates, weeklyTrainingCounts } from "@/lib/studentHome";
import { readDayOverride, resolveDayPlan } from "@/lib/dietDayMode";
import { checkinStatus, feedbackCountdownKey, fetchFeedbackCountdown } from "@/lib/feedbackCountdown";
import { workoutKeyLabel } from "@/lib/busyWeek";
import "./home.css";

export type HomeTodayPlan =
  | { tipo: "descanso" }
  | { tipo: "treino"; letra: string; foco: string | null; busy?: true; restSuggested?: boolean };

interface Props {
  userId: string;
  /** Sufixo do modo espelho ("previewAs=…"), vazio para a própria aluna. */
  previewQS: string;
  name: string;
  nameLoading: boolean;
  streak: number;
  trainedToday: boolean;
  doneDates: string[];
  logsLoading: boolean;
  payload: Record<string, unknown> | null;
  protocolLoading: boolean;
  hasProtocol: boolean | undefined;
  today: HomeTodayPlan | null;
  todayRegistered: boolean;
  confirmDisabled: boolean;
  onConfirm: () => void;
  nudge: string | null | undefined;
  guidelinesNew: boolean;
  onOpenGuidelines: () => void;
  unreadFeedback: boolean;
  anamnesisEditsLeft: number;
  warningDays?: number;
  snoozedUntil?: string | null;
  coachName?: string | null;
  isPartner: boolean;
  alerts: ReactNode;
  planCard: ReactNode;
  footer: ReactNode;
  onProfile: () => void;
  onLogout?: () => void;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const weekdayName = (d: Date) => cap(d.toLocaleDateString("pt-BR", { weekday: "long" }));
const longDate = (d: Date) => `${weekdayName(d)}, ${d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}`;
const greeting = (d: Date) => (d.getHours() < 12 ? "Bom dia" : d.getHours() < 18 ? "Boa tarde" : "Boa noite");

type Workout = { key?: unknown; focus?: unknown; exercises?: unknown };

export default function StudentHomeNext(props: Props) {
  const {
    userId, previewQS, name, nameLoading, streak, trainedToday, doneDates, logsLoading, payload, protocolLoading, hasProtocol,
    today, todayRegistered, confirmDisabled, onConfirm, nudge, guidelinesNew, onOpenGuidelines, unreadFeedback,
    anamnesisEditsLeft, warningDays, snoozedUntil, coachName, isPartner, alerts, planCard, footer, onProfile, onLogout,
  } = props;
  const navigate = useNavigate();
  const go = (path: string) => navigate(previewQS ? `${path}${path.includes("?") ? "&" : "?"}${previewQS}` : path);

  const now = new Date();
  const dates = weekDates(now);
  const todayIdx = (now.getDay() + 6) % 7;
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? todayIdx;

  const busy = today?.tipo === "treino" && !!today.busy;
  // buildWeekStrip devolve na ordem de WEEKDAYS; aqui a semana é sempre segunda → domingo.
  const byKey = new Map(buildWeekStrip(payload).map((d) => [d.key, d]));
  const strip = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"].map((key) => byKey.get(key)!);
  const doneKeys = new Set(doneDates.map((d) => localDateKey(d)));
  const setup = (payload?.setup ?? {}) as { carbCycle?: unknown };
  const hasCarbCycle = setup.carbCycle === true || payload?.carbCycle === true;
  const showCarb = hasCarbCycle || strip.some((d) => d.carb !== "base");

  // Hoje segue a escolha feita na dieta ("Hoje não vou treinar" / "vou treinar").
  const dayPlan = resolveDayPlan({
    plannedTraining: today?.tipo === "treino",
    plannedCarb: strip[todayIdx].carb,
    override: readDayOverride(userId, localDateKey(now)),
    hasCarbCycle,
  });
  strip[todayIdx] = { ...strip[todayIdx], carb: dayPlan.carb };
  const meal = busy ? null : nextMeal(payload?.meals, dayPlan.dayType, now);

  const viewingToday = busy || selected === todayIdx;
  const dayInfo = strip[selected];
  const letter = viewingToday
    ? today?.tipo === "treino" ? today.letra : ""
    : dayInfo.workoutKey && dayInfo.workoutKey !== "REST" ? dayInfo.workoutKey : "";
  const workouts = (Array.isArray(payload?.workouts) ? payload.workouts : []) as Workout[];
  const workout = workouts.find((w) => String(w.key) === letter);
  const focus = viewingToday && today?.tipo === "treino"
    ? today.foco
    : typeof workout?.focus === "string" ? workout.focus : null;
  const exercises = !busy && Array.isArray(workout?.exercises) ? workout.exercises.length : 0;
  const title = !letter ? "Descanso" : busy ? workoutKeyLabel(letter).replace("Semana corrida ", "Treino ") : `Treino ${letter}`;
  const dayDone = viewingToday ? trainedToday : doneKeys.has(localDateKey(dates[selected]));

  const { data: countdown } = useQuery({
    queryKey: feedbackCountdownKey(userId),
    queryFn: () => fetchFeedbackCountdown(userId),
  });
  const checkin = checkinStatus(countdown, warningDays, snoozedUntil);

  const weeks = weeklyTrainingCounts(doneDates, now);
  const total = weeks.reduce((a, b) => a + b, 0);
  const initials = name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase() || "?";
  const waiting = hasProtocol === false;

  const notice = (
    <li className="eph-notice">
      <button type="button" onClick={onOpenGuidelines}>
        <BookOpen size={19} />
        <span className="eph-text">
          <strong>Atenção: leia as diretrizes</strong>
          <span>Diretrizes e suplementação</span>
        </span>
        {guidelinesNew && <span className="eph-new">Novo</span>}
        <ChevronRight size={16} />
      </button>
    </li>
  );

  return (
    <div className="eph">
      <header className="eph-top">
        <div className="eph-who">
          {nameLoading ? <span className="eph-ghost" style={{ width: 160, height: 20 }} /> : <h1>{greeting(now)}, {name.split(" ")[0] || "Aluna"}</h1>}
          <p>
            {longDate(now)}
            {streak >= 2 && <span className="eph-streak"><Flame size={13} /> {streak} dias seguidos</span>}
          </p>
        </div>
        <button type="button" className="eph-avatar" onClick={onProfile} aria-label="Abrir seu perfil">
          {nameLoading ? <User size={17} /> : initials}
        </button>
        {onLogout && (
          <button type="button" className="eph-icon" onClick={onLogout} aria-label="Sair">
            <LogOut size={17} />
          </button>
        )}
      </header>

      {alerts}

      {protocolLoading ? (
        <section className="eph-plate eph-loading" aria-busy="true" aria-label="Carregando seu dia">
          <span className="eph-ghost" style={{ width: "45%", height: 38 }} />
          <span className="eph-ghost" style={{ width: "65%" }} />
          <span className="eph-ghost" style={{ width: "100%", height: 50, marginTop: 12 }} />
          <span className="eph-ghost" style={{ width: "100%", height: 90, marginTop: 12 }} />
        </section>
      ) : waiting || !today ? (
        <section className="eph-plate" aria-label="Seu protocolo">
          <h2 className="eph-title eph-title-sm">{waiting ? "Seu plano está sendo montado" : "Seu dia"}</h2>
          <p className="eph-focus eph-soft">
            {waiting ? "Quando o plano ficar pronto, ele aparece aqui." : "Não deu para carregar o plano agora. Tente de novo em instantes."}
          </p>
        </section>
      ) : (
        <section className="eph-plate" aria-label="Seu dia">
          <div className="eph-day-info" key={selected}>
            {!viewingToday && <p className="eph-when">{weekdayName(dates[selected])}, dia {dates[selected].getDate()}</p>}
            {busy && <p className="eph-when">Semana corrida, próximo da sequência</p>}
            <h2 className="eph-title">{title}</h2>
            <p className="eph-focus">{letter ? focus || "Seu treino do plano" : "Recuperar também faz parte do plano."}</p>
            {letter && exercises > 0 && <p className="eph-meta">{exercises} {exercises === 1 ? "exercício" : "exercícios"}</p>}
            {showCarb && !busy && (
              <p className="eph-carb"><Flame size={15} /> Carbo {CARB_LABEL[dayInfo.carb].toLowerCase()}</p>
            )}
            {busy && today.tipo === "treino" && today.restSuggested && (
              <p className="eph-meta" data-testid="busy-rest-hint">
                Você treinou ontem: hoje pode ser descanso. Se for treinar, use o treino acima.
              </p>
            )}
            {viewingToday && nudge && <p className="eph-nudge">{nudge}</p>}
          </div>

          <div className="eph-actions">
            {letter ? (
              <>
                <button
                  type="button"
                  className={viewingToday && !trainedToday ? "eph-primary" : "eph-secondary"}
                  onClick={() => go(viewingToday ? `/workout-plan?start=${encodeURIComponent(letter)}` : "/workout-plan")}
                >
                  {viewingToday && !trainedToday ? <><Play size={17} fill="currentColor" /> Começar treino</> : "Ver treino"}
                </button>
                {viewingToday && (todayRegistered || trainedToday ? (
                  <p className="eph-done"><Check size={15} /> Treino de hoje registrado</p>
                ) : (
                  <button type="button" className="eph-quiet" disabled={confirmDisabled} onClick={onConfirm}>
                    Já treinei hoje
                  </button>
                ))}
              </>
            ) : (
              <button type="button" className={viewingToday ? "eph-primary" : "eph-secondary"} onClick={() => go("/routine")}>
                Ver dieta
              </button>
            )}
          </div>

          {!busy && (
            <div className="eph-week">
              <div className="eph-week-days" role="group" aria-label="Sua semana">
                {strip.map((d, i) => {
                  const done = doneKeys.has(localDateKey(dates[i]));
                  const w = d.workoutKey && d.workoutKey !== "REST" ? d.workoutKey : "";
                  return (
                    <button
                      key={d.key}
                      type="button"
                      className={`eph-day${i === todayIdx ? " is-today" : ""}${selected === i ? " is-selected" : ""}`}
                      aria-pressed={selected === i}
                      aria-label={`${weekdayName(dates[i])}: ${w ? `treino ${w}` : "descanso"}${showCarb ? `, carbo ${CARB_LABEL[d.carb].toLowerCase()}` : ""}${done ? ", feito" : ""}`}
                      onClick={() => setPicked(i)}
                    >
                      <span className="eph-day-name">{d.abbr.charAt(0)}</span>
                      <span className="eph-day-letter">{done ? <Check size={14} strokeWidth={2.5} /> : w || "–"}</span>
                      {showCarb && <span className="eph-day-track"><span className={`eph-day-bar is-${d.carb}`} /></span>}
                    </button>
                  );
                })}
              </div>
              {showCarb && <p className="eph-week-key">Em cima, o treino. Embaixo, o carbo do dia.</p>}
              {dayDone && !viewingToday && <p className="eph-week-key">Treino feito nesse dia.</p>}
            </div>
          )}
        </section>
      )}

      {planCard}

      <ul className="eph-rows">
        {guidelinesNew && notice}
        <li>
          <button type="button" onClick={() => go("/routine")}>
            <Utensils size={19} />
            <span className="eph-text">
              <strong>Dieta</strong>
              <span>{waiting ? "Aguardando protocolo" : meal ? `Próxima: ${meal.name}, ${meal.time}` : "Plano alimentar, substituições e macros"}</span>
            </span>
            <ChevronRight size={16} />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("/workout-plan")}>
            <Dumbbell size={19} />
            <span className="eph-text">
              <strong>Treino</strong>
              <span>{waiting ? "Aguardando protocolo" : "Séries, cadência e orientações"}</span>
            </span>
            {logsLoading ? null : trainedToday ? <span className="eph-value is-done">Feito hoje</span>
              : today?.tipo === "treino" ? <span className="eph-value">Pendente</span> : null}
            <ChevronRight size={16} />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("/check-in")}>
            <CalendarCheck size={19} />
            <span className="eph-text">
              <strong>Check-in</strong>
              {checkin
                ? <span className="eph-meter" aria-hidden="true"><i className={checkin.late ? "is-late" : ""} style={{ width: `${Math.max(6, Math.min(1, checkin.ratio) * 100)}%` }} /></span>
                : <span>Feedback periódico ao treinador</span>}
            </span>
            {checkin && <span className={`eph-value${checkin.late ? " is-late" : ""}`}>{checkin.label}</span>}
            <ChevronRight size={16} />
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go("/evolution")}>
            <LineChart size={19} />
            <span className="eph-text">
              <strong>Evolução</strong>
              <span>{total} {total === 1 ? "treino" : "treinos"} em 4 semanas</span>
            </span>
            {unreadFeedback ? <span className="eph-new">Novo feedback</span> : (
              <svg className="eph-spark" width="52" height="28" viewBox="0 0 52 28" role="img" aria-label={`Treinos por semana: ${weeks.join(", ")}`}>
                {weeks.map((v, i) => {
                  const h = Math.max(3, Math.min(28, v * 5));
                  return <rect key={i} x={i * 14} y={28 - h} width="8" height={h} rx="2" className={i === 3 ? "is-now" : ""} />;
                })}
              </svg>
            )}
            <ChevronRight size={16} />
          </button>
          {anamnesisEditsLeft > 0 && (
            <button type="button" className="eph-sublink" onClick={() => go("/anamnesis?mode=edit")}>
              <FileEdit size={13} /> Editar anamnese ({anamnesisEditsLeft}x restante)
            </button>
          )}
        </li>
        <li>
          <button type="button" onClick={() => go("/shopping-list")}>
            <ShoppingBasket size={19} />
            <span className="eph-text">
              <strong>Lista de compras</strong>
              <span>Compras agregadas e PDF</span>
            </span>
            <ChevronRight size={16} />
          </button>
        </li>
        {isPartner && (
          <li>
            <button type="button" onClick={() => navigate("/parceria")}>
              <Handshake size={19} />
              <span className="eph-text">
                <strong>Parcerias</strong>
                <span>Seus indicados e comissões</span>
              </span>
              <ChevronRight size={16} />
            </button>
          </li>
        )}
        {!guidelinesNew && notice}
      </ul>

      {coachName && (
        <p className="eph-coach"><TrendingUp size={14} aria-hidden="true" /> Seu treinador: <strong>{coachName}</strong></p>
      )}
      {footer}
    </div>
  );
}
