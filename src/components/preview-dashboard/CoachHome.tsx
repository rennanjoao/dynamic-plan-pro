import { useCallback, useMemo, useState } from "react";
import { Bell, CalendarClock, ChevronRight, Dumbbell, Eye, EyeOff, Handshake, MessageCircle, NotebookPen, Search, UserPlus, Users, Wallet } from "lucide-react";
import { CoachStudent, QUEUE, QueueItem, STUDENTS, initials, kg, signed } from "./data";
import { Sheet, Toast, ToastData } from "./ui";

type Filter = "all" | "reply" | "pain" | "overdue" | "new";
type Sort = "priority" | "name" | "checkin";

const TABS = [
  { label: "Alunos", icon: Users },
  { label: "Financeiro", icon: Wallet },
  { label: "Treinos", icon: Dumbbell },
  { label: "Parcerias", icon: Handshake },
];
const SHORTCUTS = [
  { label: "Convidar aluno", icon: UserPlus },
  { label: "Semana corrida", icon: CalendarClock },
  { label: "Observações padrão", icon: NotebookPen },
];
const ACTION: Record<QueueItem["kind"], string> = { pain: "Responder", reply: "Responder", new: "Montar", overdue: "WhatsApp" };
const STATUS_TEXT = { ok: "Em dia", attention: "Atenção", overdue: "Atrasado" } as const;
const ORDER = { overdue: 0, attention: 1, ok: 2 } as const;
const byId = (id: string) => STUDENTS.find((s) => s.id === id)!;
const checkinText = (s: CoachStudent) => (s.checkinDays === null ? "Sem check-in" : s.checkinDays === 1 ? "Ontem" : `Há ${s.checkinDays} dias`);
const nextText = (s: CoachStudent) => (s.nextInDays === null ? "A definir" : s.nextInDays < 0 ? `${-s.nextInDays} dias de atraso` : `Em ${s.nextInDays} dias`);

export default function CoachHome() {
  const [queue, setQueue] = useState(QUEUE);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("priority");
  const [search, setSearch] = useState("");
  const [hidden, setHidden] = useState(false);
  const [reply, setReply] = useState<QueueItem | null>(null);
  const [student, setStudent] = useState<CoachStudent | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const say = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), []);

  const kindsOf = (f: Filter): QueueItem["kind"][] => (f === "reply" ? ["reply", "pain"] : f === "all" ? ["pain", "reply", "new", "overdue"] : [f]);
  const count = (f: Filter) => (f === "all" ? STUDENTS.length : queue.filter((q) => kindsOf(f).includes(q.kind)).length);
  const chips: { id: Filter; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "reply", label: "Esperando resposta" },
    { id: "pain", label: "Com dor" },
    { id: "overdue", label: "Em atraso" },
    { id: "new", label: "Sem protocolo" },
  ];

  const query = search.trim().toLowerCase();
  const matches = (s: CoachStudent) => !query || s.name.toLowerCase().includes(query);
  const visibleQueue = queue.filter((q) => kindsOf(filter).includes(q.kind) && matches(byId(q.studentId)));
  const list = useMemo(() => {
    const ids = new Set(queue.filter((q) => kindsOf(filter).includes(q.kind)).map((q) => q.studentId));
    return STUDENTS.filter((s) => (filter === "all" || ids.has(s.id)) && matches(s)).sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name, "pt-BR")
        : sort === "checkin" ? (b.checkinDays ?? -1) - (a.checkinDays ?? -1)
        : ORDER[a.status] - ORDER[b.status]);
    // matches e kindsOf derivam de query e filter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, filter, sort, query]);

  const resolve = (item: QueueItem, message: string) => {
    const before = queue;
    setReply(null);
    setLeaving(item.id);
    window.setTimeout(() => {
      setQueue((current) => current.filter((q) => q.id !== item.id));
      setLeaving(null);
      say(message, () => setQueue(before));
    }, 180);
  };

  const act = (item: QueueItem) => {
    if (item.kind === "pain" || item.kind === "reply") setReply(item);
    else if (item.kind === "new") say("No app, abre o construtor de protocolo");
    else say("No app, abre a conversa no WhatsApp");
  };

  const waiting = count("reply");

  return (
    <div className={`ep-app ep-coach${hidden ? " is-private" : ""}`}>
      <aside className="ep-rail">
        <p className="ep-brand"><b>EP</b><span>Elite Prime</span></p>
        <nav aria-label="Áreas">
          {TABS.map(({ label, icon: Icon }, i) => (
            <button key={label} type="button" className={i === 0 ? "is-active" : ""} aria-current={i === 0 ? "page" : undefined} title={label}
              onClick={() => i !== 0 && say(`Na prévia só a aba Alunos está desenhada`)}>
              <Icon size={19} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <button type="button" className="ep-rail-foot" onClick={() => setHidden(!hidden)} aria-pressed={hidden} title="Modo privacidade">
          {hidden ? <EyeOff size={19} /> : <Eye size={19} />}<span>{hidden ? "Mostrar nomes" : "Ocultar nomes"}</span>
        </button>
      </aside>

      <div className="ep-scroll">
        <div className="ep-main ep-enter">
          <header className="ep-bar">
            <h1>Alunos</h1>
            <label className="ep-search">
              <Search size={16} aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar aluno" aria-label="Buscar aluno" />
            </label>
            <button type="button" className="ep-icon ep-only-narrow" onClick={() => setHidden(!hidden)} aria-label="Ocultar nomes" aria-pressed={hidden}>{hidden ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            <button type="button" className="ep-icon" onClick={() => say("No app, abre as notificações")} aria-label="Notificações"><Bell size={18} /></button>
          </header>

          <div className="ep-chips" role="group" aria-label="Filtrar alunos">
            {chips.map((c) => (
              <button key={c.id} type="button" aria-pressed={filter === c.id} className={filter === c.id ? "is-active" : ""} onClick={() => setFilter(c.id)}>
                {c.label}<b>{count(c.id)}</b>
              </button>
            ))}
          </div>

          <div className="ep-cols">
            <section className="ep-plate ep-queue" aria-labelledby="ep-queue-title">
              <div className="ep-head">
                <h2 id="ep-queue-title">Fila de hoje</h2>
                <p>{queue.length === 0 ? "Nada pendente" : `${waiting} esperando resposta, ${queue.length} no total`}</p>
              </div>
              {visibleQueue.length === 0 ? (
                <p className="ep-empty">{queue.length === 0 ? "Tudo em dia. Nenhuma pendência para hoje." : "Nenhuma pendência neste filtro."}</p>
              ) : (
                <ul>
                  {visibleQueue.map((item) => {
                    const s = byId(item.studentId);
                    return (
                      <li key={item.id} className={`is-${item.kind}${leaving === item.id ? " is-leaving" : ""}`}>
                        <span className="ep-face">{hidden ? "•" : initials(s.name)}</span>
                        <span className="ep-q-text">
                          <strong className="ep-name">{s.name}</strong>
                          <span>{item.reason}</span>
                          <small>{item.age}</small>
                        </span>
                        <span className="ep-q-actions">
                          {item.kind === "overdue" && <button type="button" className="ep-quiet" onClick={() => resolve(item, "Alerta adiado por 5 dias")}>Adiar</button>}
                          <button type="button" className={item.kind === "overdue" ? "ep-pill is-chat" : "ep-pill is-main"} onClick={() => act(item)} aria-label={`${ACTION[item.kind]}: ${hidden ? "aluno" : s.name}`}>
                            {item.kind === "overdue" && <MessageCircle size={15} />}<span>{ACTION[item.kind]}</span>
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="ep-side">
              {SHORTCUTS.map(({ label, icon: Icon }) => (
                <button key={label} type="button" onClick={() => say(`No app, abre: ${label}`)}>
                  <Icon size={18} /><span>{label}</span><ChevronRight size={15} />
                </button>
              ))}
            </div>

            <section className="ep-all" aria-labelledby="ep-all-title">
              <div className="ep-head">
                <h2 id="ep-all-title">{filter === "all" ? "Todos os alunos" : "Alunos do filtro"}</h2>
                <label className="ep-sort">Ordenar
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="priority">por prioridade</option>
                    <option value="checkin">por check-in mais antigo</option>
                    <option value="name">por nome</option>
                  </select>
                </label>
              </div>
              <div className="ep-table-head" aria-hidden="true"><span>Aluno</span><span>Último check-in</span><span>Próximo</span><span>Peso</span><span>Situação</span></div>
              {list.length === 0 && <p className="ep-empty">Nenhum aluno encontrado.</p>}
              <ul>
                {list.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setStudent(s)}>
                      <span className="ep-t-name"><strong className="ep-name">{s.name}</strong><small>{s.goal}</small></span>
                      <span className="ep-t-last">{checkinText(s)}</span>
                      <span className="ep-t-next">{nextText(s)}</span>
                      <span className="ep-t-weight">{s.weight === null ? "–" : kg(s.weight)}{s.delta !== null && <small>{signed(s.delta)}</small>}</span>
                      <span className={`ep-state is-${s.status}`}>{STATUS_TEXT[s.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>

      <nav className="ep-tabs" aria-label="Áreas">
        {TABS.map(({ label, icon: Icon }, i) => (
          <button key={label} type="button" className={i === 0 ? "is-active" : ""} onClick={() => i !== 0 && say("Na prévia só a aba Alunos está desenhada")}>
            <Icon size={19} />{label}
          </button>
        ))}
      </nav>

      {reply && (() => {
        const s = byId(reply.studentId);
        const c = reply.checkin!;
        return (
          <Sheet title={hidden ? "Aluno" : s.name} subtitle={`Check-in ${checkinText(s).toLowerCase()}`} onClose={() => setReply(null)}>
            <p className="ep-note">No app, "Responder" abre o protocolo. Aqui vai um resumo para você simular o fim da resposta.</p>
            <dl className="ep-stats">
              <div><dt>Peso</dt><dd>{s.weight === null ? "–" : kg(s.weight)}</dd></div>
              <div><dt>Variação</dt><dd>{s.delta === null ? "–" : signed(s.delta)}</dd></div>
              <div><dt>Sono</dt><dd>{c.sleep}</dd></div>
              <div><dt>Energia</dt><dd>{c.energy}</dd></div>
              <div><dt>Adesão</dt><dd>{c.adherence}</dd></div>
            </dl>
            <blockquote>{c.comment}</blockquote>
            <button type="button" className="ep-primary" onClick={() => resolve(reply, "Feedback enviado (simulação)")}>Publicar e dar feedback</button>
            <button type="button" className="ep-secondary" onClick={() => resolve(reply, "Protocolo atualizado (simulação)")}>Só atualizar o protocolo</button>
            <p className="ep-note">Os dois caminhos tiram o alerta deste aluno.</p>
          </Sheet>
        );
      })()}
      {student && (
        <Sheet title={hidden ? "Aluno" : student.name} subtitle={student.goal} onClose={() => setStudent(null)}>
          <ul className="ep-list">
            <li><span>Último check-in</span><span>{checkinText(student)}</span></li>
            <li><span>Próximo check-in</span><span>{nextText(student)}</span></li>
            <li><span>Peso</span><span>{student.weight === null ? "Sem registro" : kg(student.weight)}</span></li>
            <li><span>Situação</span><span>{STATUS_TEXT[student.status]}</span></li>
          </ul>
          <button type="button" className="ep-primary" onClick={() => { setStudent(null); say("No app, abre o protocolo"); }}>Abrir protocolo</button>
          <button type="button" className="ep-secondary" onClick={() => { setStudent(null); say("No app, abre a ficha completa"); }}>Ver ficha completa</button>
        </Sheet>
      )}
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
