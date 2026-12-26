import { useCallback, useState } from "react";
import { BookOpen, CalendarCheck, Check, ChevronRight, ClipboardList, Flame, Handshake, LineChart, MessageCircle, Play, ShoppingBasket, Utensils } from "lucide-react";
import { AlunaScenario, CARB_TEXT, DayPlan, KCAL, MEALS, WORKOUTS, buildWeek } from "./data";
import { Sheet, Toast, ToastData } from "./ui";

type Panel = null | "workout" | "diet" | "checkin" | "billing" | "profile" | "progress";

const DAY_LETTER = ["S", "T", "Q", "Q", "S", "S", "D"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const weekday = (d: Date) => cap(d.toLocaleDateString("pt-BR", { weekday: "long" }));
const longDate = (d: Date) => `${weekday(d)}, ${d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}`;
const greeting = (d: Date) => (d.getHours() < 12 ? "Bom dia" : d.getHours() < 18 ? "Boa tarde" : "Boa noite");

function WeekStrip({ week, selected, onSelect }: { week: DayPlan[]; selected: number; onSelect: (i: number) => void }) {
  return (
    <div className="ep-week">
      <div className="ep-week-days" role="group" aria-label="Sua semana">
        {week.map((d, i) => (
          <button
            key={i}
            type="button"
            className={`ep-day${d.isToday ? " is-today" : ""}${selected === i ? " is-selected" : ""}`}
            aria-pressed={selected === i}
            aria-label={`${weekday(d.date)}: ${d.letter ? `treino ${d.letter}` : "descanso"}, ${CARB_TEXT[d.carb].toLowerCase()}${d.done ? ", feito" : ""}`}
            onClick={() => onSelect(i)}
          >
            <span className="ep-day-name">{DAY_LETTER[i]}</span>
            <span className="ep-day-letter">{d.done ? <Check size={14} strokeWidth={2.5} /> : d.letter ?? "–"}</span>
            <span className="ep-day-track"><span className={`ep-day-bar is-${d.carb}`} /></span>
          </button>
        ))}
      </div>
      <p className="ep-week-key">Em cima, o treino. Embaixo, o carbo do dia.</p>
    </div>
  );
}

export default function AlunaHome({ scenario }: { scenario: AlunaScenario }) {
  const [now] = useState(() => new Date());
  const [week, setWeek] = useState(() => buildWeek(now, scenario === "rest" ? "rest" : "training"));
  const todayIdx = week.findIndex((d) => d.isToday);
  const [selected, setSelected] = useState(todayIdx);
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [checkinSent, setCheckinSent] = useState(false);
  const [billingPaid, setBillingPaid] = useState(false);
  const [payMethod, setPayMethod] = useState<"pix" | "card" | null>(null);
  const [guidelinesRead, setGuidelinesRead] = useState(false);
  const clearToast = useCallback(() => setToast(null), []);
  const say = (text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo });

  const day = week[selected];
  const today = week[todayIdx];
  const workout = day.letter ? WORKOUTS[day.letter] : null;
  const meals = MEALS.filter((m) => today.letter || !m.trainingOnly);
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const nextMeal = meals.find((m) => m.time > clock);

  const late = scenario === "late" && !checkinSent;
  const billing = scenario === "billing" && !billingPaid;
  const nextCheckin = checkinSent ? 14 : 6;
  const dueDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toLocaleDateString("pt-BR");
  const weeks = [3, 4, 3, week.filter((d) => d.done).length];
  const total = weeks.reduce((a, b) => a + b, 0);

  const notice = (
    <li className="ep-notice">
      <button type="button" onClick={() => { setGuidelinesRead(true); say("No app, abre Diretrizes e Suplementação"); }}>
        <BookOpen size={19} />
        <span className="ep-row-text">
          <strong>Atenção: leia as diretrizes</strong>
          <span>Informações do seu protocolo</span>
        </span>
        {!guidelinesRead && <span className="ep-new">Novo</span>}
        <ChevronRight size={16} />
      </button>
    </li>
  );

  const confirmToday = () => {
    const before = week;
    setWeek(week.map((d) => (d.isToday ? { ...d, done: true } : d)));
    say("Treino de hoje confirmado", () => setWeek(before));
  };

  return (
    <div className="ep-app">
      <div className="ep-scroll">
        <div className="ep-aluna ep-enter">
          <header className="ep-top">
            <div>
              <h1 className="ep-hello">{greeting(now)}, Marina</h1>
              <p className="ep-sub">{longDate(now)}</p>
            </div>
            <button type="button" className="ep-avatar" onClick={() => setPanel("profile")} aria-label="Abrir seu perfil">MT</button>
          </header>

          {scenario === "loading" ? (
            <div aria-busy="true" aria-label="Carregando seu dia" className="ep-skeleton">
              <div className="ep-plate ep-skel-plate">
                <span style={{ width: "45%", height: 40 }} />
                <span style={{ width: "65%" }} />
                <span style={{ width: "50%" }} />
                <span style={{ width: "100%", height: 52, marginTop: 12 }} />
                <span style={{ width: "100%", height: 96, marginTop: 12 }} />
              </div>
              <span style={{ height: 56 }} /><span style={{ height: 56 }} /><span style={{ height: 56 }} />
            </div>
          ) : (
            <>
              {(late || billing) && (
                <div className="ep-urgent" role="alert">
                  <div>
                    <strong>{late ? "Check-in atrasado há 3 dias" : "Mensalidade vence amanhã"}</strong>
                    <p>{late ? "Envie para seu treinador ajustar o plano." : "R$ 150,00, valor de exemplo."}</p>
                  </div>
                  <button type="button" onClick={() => setPanel(late ? "checkin" : "billing")}>{late ? "Enviar" : "Pagar"}</button>
                </div>
              )}

              {scenario === "empty" ? (
                <section className="ep-plate" aria-label="Seu protocolo">
                  <h2 className="ep-title ep-title-sm">Seu plano está sendo montado</h2>
                  <p className="ep-focus">Sua anamnese chegou. Quando o plano ficar pronto, ele aparece aqui.</p>
                  <button type="button" className="ep-primary" onClick={() => say("No app, abre o WhatsApp do seu treinador")}>
                    <MessageCircle size={18} /> Falar com seu treinador
                  </button>
                </section>
              ) : (
                <section className="ep-plate" aria-label="Seu dia">
                  <div className="ep-fade" key={selected}>
                    {!day.isToday && <p className="ep-when">{weekday(day.date)}, dia {day.date.getDate()}</p>}
                    <h2 className="ep-title">{day.letter ? `Treino ${day.letter}` : "Descanso"}</h2>
                    <p className="ep-focus">{workout ? workout.focus : "Recuperar também faz parte do plano."}</p>
                    <p className="ep-meta">{workout ? workout.meta : "Aeróbico leve de 30 min, se quiser."}</p>
                    <p className="ep-carb"><Flame size={15} /> {CARB_TEXT[day.carb]}, {KCAL[day.carb]}</p>
                  </div>

                  {workout ? (
                    <>
                      <button type="button" className={day.isToday && !day.done ? "ep-primary" : "ep-secondary"} onClick={() => setPanel("workout")}>
                        {day.isToday && !day.done ? <><Play size={17} fill="currentColor" /> Começar treino</> : "Ver treino"}
                      </button>
                      {day.isToday && (day.done
                        ? <p className="ep-done"><Check size={15} /> Treino de hoje feito</p>
                        : <button type="button" className="ep-quiet" onClick={confirmToday}>Já treinei hoje</button>)}
                    </>
                  ) : (
                    <button type="button" className={day.isToday ? "ep-primary" : "ep-secondary"} onClick={() => setPanel("diet")}>Ver dieta do dia</button>
                  )}

                  <WeekStrip week={week} selected={selected} onSelect={setSelected} />
                </section>
              )}

              {scenario !== "empty" && (
                <ul className="ep-rows">
                  {!guidelinesRead && notice}
                  <li>
                    <button type="button" onClick={() => setPanel("diet")}>
                      <Utensils size={19} />
                      <span className="ep-row-text">
                        <strong>Dieta de hoje</strong>
                        <span>{nextMeal ? `Próxima: ${nextMeal.name.toLowerCase()}, ${nextMeal.time}` : "Refeições de hoje encerradas"}</span>
                      </span>
                      <span className="ep-row-value">{meals.length} refeições</span>
                      <ChevronRight size={16} />
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => setPanel("checkin")}>
                      <CalendarCheck size={19} />
                      <span className="ep-row-text">
                        <strong>Check-in</strong>
                        <span className="ep-meter" aria-hidden="true"><i className={late ? "is-late" : ""} style={{ width: late ? "100%" : `${((14 - nextCheckin) / 14) * 100 + 6}%` }} /></span>
                      </span>
                      <span className={`ep-row-value${late ? " is-late" : ""}`}>{late ? "Atrasado" : `Em ${nextCheckin} dias`}</span>
                      <ChevronRight size={16} />
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => setPanel("progress")}>
                      <LineChart size={19} />
                      <span className="ep-row-text">
                        <strong>Constância</strong>
                        <span>{total} treinos em 4 semanas</span>
                      </span>
                      <svg className="ep-spark" width="52" height="28" viewBox="0 0 52 28" role="img" aria-label={`Treinos por semana: ${weeks.join(", ")}`}>
                        {weeks.map((v, i) => (
                          <rect key={i} x={i * 14} y={28 - Math.max(3, v * 6)} width="8" height={Math.max(3, v * 6)} rx="2" className={i === 3 ? "is-now" : ""} />
                        ))}
                      </svg>
                      <ChevronRight size={16} />
                    </button>
                  </li>
                  {guidelinesRead && notice}
                </ul>
              )}

              <nav className="ep-foot" aria-label="Mais">
                <button type="button" onClick={() => say("No app, abre as Parcerias, para quem é parceira")}><Handshake size={18} />Parcerias</button>
                <button type="button" onClick={() => say("No app, abre a Lista de Compras")}><ShoppingBasket size={18} />Compras</button>
                <button type="button" onClick={() => say("No app, abre a sua Evolução")}><LineChart size={18} />Evolução</button>
                <button type="button" onClick={() => say("No app, abre o WhatsApp do seu treinador")}><MessageCircle size={18} />Treinador</button>
              </nav>
            </>
          )}
        </div>
      </div>

      {panel === "workout" && workout && (
        <Sheet title={`Treino ${day.letter}`} subtitle={workout.focus} onClose={() => setPanel(null)}>
          <ul className="ep-list">
            {workout.exercises.map(([name, sets]) => <li key={name}><span>{name}</span><span>{sets}</span></li>)}
          </ul>
          <button type="button" className="ep-primary" onClick={() => { setPanel(null); say("No app, abre o Modo Treino"); }}>
            <Play size={17} fill="currentColor" /> Abrir Modo Treino
          </button>
        </Sheet>
      )}
      {panel === "diet" && (
        <Sheet title="Dieta de hoje" subtitle={`${CARB_TEXT[today.carb]}, ${KCAL[today.carb]}`} onClose={() => setPanel(null)}>
          <ul className="ep-list">
            {meals.map((m) => (
              <li key={m.name} className={m === nextMeal ? "is-next" : ""}>
                <span><strong>{m.name}</strong><small>{m.food}</small></span><span>{m.time}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="ep-primary" onClick={() => { setPanel(null); say("No app, abre a dieta completa"); }}>
            <ClipboardList size={17} /> Abrir dieta completa
          </button>
        </Sheet>
      )}
      {panel === "checkin" && (
        <Sheet title="Check-in" subtitle={late ? "Atrasado há 3 dias" : `Próximo em ${nextCheckin} dias`} onClose={() => setPanel(null)}>
          <p className="ep-note">No app, abre o formulário completo com medidas e fotos. Aqui o envio é só uma simulação.</p>
          <button type="button" className="ep-primary" onClick={() => { setCheckinSent(true); setPanel(null); say("Check-in enviado (simulação)"); }}>Simular envio</button>
        </Sheet>
      )}
      {panel === "billing" && (
        <Sheet title="Pagar mensalidade" subtitle={`R$ 150,00, vence ${dueDate} (valor de exemplo)`} onClose={() => setPanel(null)}>
          <p className="ep-note">Forma de pagamento</p>
          <div className="ep-seg ep-pay" role="group" aria-label="Forma de pagamento">
            <button type="button" aria-pressed={payMethod === "pix"} onClick={() => setPayMethod("pix")}>PIX</button>
            <button type="button" aria-pressed={payMethod === "card"} onClick={() => setPayMethod("card")}>Cartão de crédito</button>
          </div>
          {payMethod === "pix" && (
            <>
              <p className="ep-note">Chave PIX</p>
              <p className="ep-code">contato@eliteprimehub.com.br</p>
              <button type="button" className="ep-primary" onClick={() => say("Chave copiada (simulação)")}>Copiar chave</button>
              <button type="button" className="ep-secondary" onClick={() => { setBillingPaid(true); setPanel(null); say("Treinador avisado (simulação)"); }}>Já efetuei o pagamento</button>
            </>
          )}
          {payMethod === "card" && (
            <>
              <p className="ep-note">Mensagem que vai para o WhatsApp do treinador</p>
              <p className="ep-code">{`Oi! Preciso do link de pagamento para pagar minha mensalidade no cartão de crédito. Valor: R$ 150,00, vencimento ${dueDate}.`}</p>
              <button type="button" className="ep-primary" onClick={() => say("No app, abre o WhatsApp com essa mensagem")}>Pedir link no WhatsApp</button>
            </>
          )}
        </Sheet>
      )}
      {panel === "progress" && (
        <Sheet title="Constância" subtitle={`${total} treinos em 4 semanas`} onClose={() => setPanel(null)}>
          <ul className="ep-list">
            {["Há 3 semanas", "Há 2 semanas", "Semana passada", "Esta semana"].map((label, i) => (
              <li key={label}><span>{label}</span><span>{weeks[i]} treinos</span></li>
            ))}
          </ul>
        </Sheet>
      )}
      {panel === "profile" && (
        <Sheet title="Marina T." subtitle="Seu treinador: Rennan" onClose={() => setPanel(null)}>
          <ul className="ep-menu">
            {["Meus dados", "Novidades do app", "Privacidade", "Sair"].map((label) => (
              <li key={label}><button type="button" onClick={() => { setPanel(null); say(`No app, abre: ${label}`); }}>{label}<ChevronRight size={16} /></button></li>
            ))}
          </ul>
        </Sheet>
      )}
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
