/** Rascunho do feedback do treinador, guardado neste aparelho por check-in. */
const key = (checkInId: string) => `coach_feedback_draft:${checkInId}`;

export function loadFeedbackDraft(checkInId: string): string | null {
  try {
    return localStorage.getItem(key(checkInId));
  } catch {
    return null;
  }
}

/** Guarda enquanto difere do que já está salvo; vazio ou igual apaga. */
export function saveFeedbackDraft(checkInId: string, text: string, saved: string | null | undefined): void {
  try {
    if (!text.trim() || text.trim() === (saved ?? "").trim()) localStorage.removeItem(key(checkInId));
    else localStorage.setItem(key(checkInId), text);
  } catch { /* aparelho sem espaço: segue sem rascunho */ }
}
