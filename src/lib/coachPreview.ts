// src/lib/coachPreview.ts
//
// "Ver como aluno" mostra o que o coach está montando AGORA, mesmo que:
//  - o protocolo ainda não exista no banco (aluno novo, nunca publicado);
//  - o autosave do rascunho ainda não tenha rodado (1,5 s depois da edição);
//  - o protocolo esteja inativo.
// O construtor guarda o protocolo da tela no navegador ao clicar no botão e a
// área do aluno (aberta em outra aba, com ?previewAs=…&draftPreview=1) lê daqui
// antes do rascunho salvo e do publicado. Só vale no modo prévia, no mesmo
// navegador, e expira em 6 h.

const key = (studentId: string) => `coach_preview_payload_${studentId}`;
const TTL_MS = 6 * 3600 * 1000;

export interface CoachPreview { payload: Record<string, unknown>; name: string; at: number }

export function stashCoachPreview(studentId: string, payload: unknown, name = ""): void {
  try {
    if (!studentId || !payload || typeof payload !== "object") return;
    localStorage.setItem(key(studentId), JSON.stringify({ payload, name, at: Date.now() }));
  } catch { /* sem localStorage: a prévia usa o rascunho salvo */ }
}

export function readCoachPreview(studentId: string | null | undefined, now = Date.now()): CoachPreview | null {
  try {
    if (!studentId) return null;
    const raw = localStorage.getItem(key(studentId));
    if (!raw) return null;
    const v = JSON.parse(raw) as CoachPreview;
    if (!v?.payload || typeof v.payload !== "object" || !Object.keys(v.payload).length) return null;
    if (!v.at || now - v.at > TTL_MS) { localStorage.removeItem(key(studentId)); return null; }
    return v;
  } catch {
    return null;
  }
}

/** Payload da prévia do coach (só com ?draftPreview=1). */
export function previewPayload(draftPreview: boolean, studentId: string | null | undefined): Record<string, unknown> | null {
  return draftPreview ? readCoachPreview(studentId)?.payload ?? null : null;
}
