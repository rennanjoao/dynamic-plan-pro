import { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import AlunaHome from "./AlunaHome";
import CoachHome from "./CoachHome";
import { ALUNA_SCENARIOS, AlunaScenario } from "./data";
import "./preview.css";

type View = "aluna" | "coach";
type Device = "phone" | "desktop";

/** Casca da prévia: alterna Aluna/Coach, cenário e largura. Só dados fictícios. */
export default function PreviewApp() {
  const [view, setView] = useState<View>("aluna");
  const [scenario, setScenario] = useState<AlunaScenario>("training");
  const [devices, setDevices] = useState<Record<View, Device>>({ aluna: "phone", coach: "desktop" });
  const device = devices[view];

  return (
    <div className="ep-root">
      <div className="ep-toolbar">
        <div className="ep-seg" role="group" aria-label="Visão">
          <button type="button" aria-pressed={view === "aluna"} onClick={() => setView("aluna")}>Aluna</button>
          <button type="button" aria-pressed={view === "coach"} onClick={() => setView("coach")}>Coach</button>
        </div>
        {view === "aluna" && (
          <select aria-label="Cenário" value={scenario} onChange={(e) => setScenario(e.target.value as AlunaScenario)}>
            {ALUNA_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        )}
        <div className="ep-seg ep-device-toggle" role="group" aria-label="Largura">
          <button type="button" aria-pressed={device === "phone"} onClick={() => setDevices({ ...devices, [view]: "phone" })}><Smartphone size={15} /> Celular</button>
          <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevices({ ...devices, [view]: "desktop" })}><Monitor size={15} /> Computador</button>
        </div>
        <p>Prévia, dados fictícios</p>
      </div>
      <div className="ep-stage">
        <div className={`ep-device is-${device}`}>
          {view === "aluna" ? <AlunaHome key={scenario} scenario={scenario} /> : <CoachHome />}
        </div>
      </div>
    </div>
  );
}
