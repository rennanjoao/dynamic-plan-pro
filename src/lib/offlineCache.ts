/**
 * Último protocolo carregado, guardado no aparelho da própria aluna, para abrir
 * treino e dieta com sinal fraco ou sem sinal. É apagado quando ela sai da conta
 * (ver App.tsx). Nunca usado no modo espelho nem na prévia do treinador.
 */
import { supabase } from "@/integrations/supabase/client";

const PREFIX = "offline_protocol:";
const OWNER_KEY = "offline_protocol_owner";
/** Sinal fraco: com cópia no aparelho, não deixa a aluna esperando mais que isso. */
const SLOW_MS = 6_000;
/** Idem para o login e para as conferências antes de abrir a tela. */
export const STALLED_MS = 3_000;

export type OfflineKind = "rotina" | "treino" | "inicio" | "diretrizes" | "compras";

export interface OfflineResult<T> {
  data: T;
  /** Preenchido quando o que está na tela é a cópia guardada (ISO). */
  offlineSince: string | null;
}

interface Stored<T> { savedAt: string; data: T }

const keyOf = (kind: OfflineKind, userId: string) => `${PREFIX}${kind}:${userId}`;

function load<T>(kind: OfflineKind, userId: string): Stored<T> | null {
  try {
    const raw = localStorage.getItem(keyOf(kind, userId));
    const parsed = raw ? (JSON.parse(raw) as Stored<T>) : null;
    return parsed?.savedAt && parsed.data != null ? parsed : null;
  } catch {
    return null;
  }
}

function save<T>(kind: OfflineKind, userId: string, data: T) {
  try {
    if (data == null) {
      // O servidor confirmou que não há protocolo: a cópia antiga não vale mais.
      localStorage.removeItem(keyOf(kind, userId));
      return;
    }
    localStorage.setItem(keyOf(kind, userId), JSON.stringify({ savedAt: new Date().toISOString(), data }));
    localStorage.setItem(OWNER_KEY, userId);
  } catch { /* aparelho sem espaço: segue sem cópia */ }
}

export function clearOfflineProtocol(): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) stale.push(k);
    }
    [...stale, OWNER_KEY].forEach((k) => localStorage.removeItem(k));
  } catch { /* noop */ }
}

/** Dona da cópia guardada neste aparelho (null = não há cópia). */
export function offlineOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

/** Outra conta entrou neste aparelho: a cópia da anterior não pode aparecer. */
export function forgetOtherOwner(userId: string): void {
  const owner = offlineOwner();
  if (owner && owner !== userId) clearOfflineProtocol();
}

/**
 * Sem internet a renovação do login falha, mas ele continua guardado. Nesse caso
 * (e só nele) a tela abre com a cópia do aparelho, em vez de pedir login. Não dá
 * acesso a nada no servidor: sem token válido as consultas não passam.
 */
export function offlineUserId(sessionError: unknown): string | null {
  if ((sessionError as { name?: string } | null)?.name !== "AuthRetryableFetchError") return null;
  return offlineOwner();
}

/**
 * Quem está usando o aparelho. Com o login vencido e sem sinal, a renovação fica
 * cerca de 25 s tentando (e cada chamada espera a anterior). Com cópia guardada
 * não se espera isso: `stalled` diz que o id veio da cópia, sem confirmação.
 */
export async function deviceUser(): Promise<{ id: string | null; stalled: boolean }> {
  const owner = offlineOwner();
  if (owner && navigator.onLine === false) return { id: owner, stalled: true };
  const request = supabase.auth.getSession().then(({ data, error }) => {
    const id = data.session?.user?.id ?? null;
    return id ? { id, stalled: false } : { id: offlineUserId(error), stalled: !!offlineUserId(error) };
  });
  if (!owner) return request;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<{ id: string; stalled: boolean }>((resolve) => {
        timer = setTimeout(() => resolve({ id: owner, stalled: true }), STALLED_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Busca no servidor e guarda a cópia; se a busca falhar (ou demorar demais),
 * devolve a cópia. `fetcher` precisa LANÇAR em caso de erro — nunca devolver
 * vazio, senão a falta de sinal viraria "protocolo não publicado".
 */
export async function withOfflineFallback<T>(
  kind: OfflineKind,
  userId: string,
  enabled: boolean,
  fetcher: () => Promise<T>,
): Promise<OfflineResult<T>> {
  const cached = enabled ? load<T>(kind, userId) : null;
  const fromCache = () => ({ data: cached!.data, offlineSince: cached!.savedAt });
  if (cached && typeof navigator !== "undefined" && navigator.onLine === false) return fromCache();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const request = fetcher();
    const data = cached
      ? await Promise.race([
          request,
          new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), SLOW_MS); }),
        ])
      : await request;
    // Login expirado numa rede ruim: o pedido sai sem identificação e volta vazio,
    // o que não quer dizer que o protocolo deixou de existir.
    if (cached && data == null && !(await supabase.auth.getSession()).data.session) return fromCache();
    if (enabled) save(kind, userId, data);
    return { data, offlineSince: null };
  } catch (error) {
    if (cached) return fromCache();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
