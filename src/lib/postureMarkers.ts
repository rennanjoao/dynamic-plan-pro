/**
 * Pontos sugeridos sobre as fotos do modo apresentação.
 * Junta duas fontes: a leitura postural da IA já guardada no check-in (diz O QUE
 * verificar) e os pontos do corpo achados na foto (dizem ONDE e medem o que dá
 * para medir). Tudo é hipótese para o treinador aceitar ou apagar.
 */
import type { PhotoPose, Pt } from "@/lib/photoAnnotations";
import { POSTURE_DEVIATIONS, type PostureAiSuggestion, type PostureGrade } from "@/lib/postureQuick";

/** Ponto do corpo (coordenadas 0–1 da imagem), no padrão BlazePose de 33 pontos. */
export interface Landmark { x: number; y: number; visibility?: number }
export interface PhotoBody { landmarks: Landmark[]; width: number; height: number }

export interface Measure { key: string; text: string; at: Pt }

export interface Marker {
  id: string;
  key: string;
  label: string;
  photo: string; // "kind:id/pose"
  at: Pt;
  grade: PostureGrade;
  origin: "ia" | "medida" | "ia e medida" | "manual";
  text: string;
  accepted: boolean;
}

const EAR = [7, 8], SHOULDER = [11, 12], HIP = [23, 24], KNEE = [25, 26], ANKLE = [27, 28], FOOT = [31, 32];
const NOSE = 0;

/** Abaixo disto a diferença é do próprio detector, não vale sugerir. */
export const TILT_MIN_DEG = 2.5;
export const VALGUS_MIN = 0.05; // desvio do joelho ÷ comprimento da perna
export const HEAD_FORWARD_MIN = 0.12; // orelha à frente do ombro ÷ tronco

const seen = (l?: Landmark) => !!l && (l.visibility ?? 1) >= 0.5;
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** O par em pixels, ordenado da esquerda para a direita DA IMAGEM. */
function pair(body: PhotoBody, idx: number[]): [Pt, Pt] | null {
  const [a, b] = [body.landmarks[idx[0]], body.landmarks[idx[1]]];
  if (!seen(a) || !seen(b)) return null;
  const px = [a, b].map((l) => ({ x: l.x * body.width, y: l.y * body.height })).sort((p, q) => p.x - q.x);
  return [px[0], px[1]];
}

const norm = (body: PhotoBody, p: Pt): Pt => ({ x: p.x / body.width, y: p.y / body.height });

/**
 * Lado do ALUNO a partir do lado da imagem (vale para frente e costas e não
 * depende do rótulo esquerdo/direito do detector, que erra de costas).
 */
const studentSide = (pose: PhotoPose, imageSide: "left" | "right") =>
  (pose === "frente") === (imageSide === "left") ? "direito" : "esquerdo";

function tilt(body: PhotoBody, pose: PhotoPose, idx: number[]) {
  const p = pair(body, idx);
  if (!p) return null;
  const [l, r] = p;
  if (r.x - l.x < body.width * 0.05) return null; // de lado: não dá para comparar
  const deg = (Math.atan2(r.y - l.y, r.x - l.x) * 180) / Math.PI;
  if (Math.abs(deg) < TILT_MIN_DEG) return null;
  return { deg: Math.round(Math.abs(deg)), side: studentSide(pose, deg > 0 ? "left" : "right"), at: norm(body, mid(l, r)) };
}

function kneesInward(body: PhotoBody, pose: PhotoPose): Measure | null {
  const hips = pair(body, HIP), knees = pair(body, KNEE), ankles = pair(body, ANKLE);
  if (!hips || !knees || !ankles) return null;
  const sides: Array<{ side: string; at: Pt }> = [];
  (["left", "right"] as const).forEach((imageSide, i) => {
    const h = hips[i], k = knees[i], a = ankles[i];
    const length = Math.hypot(a.x - h.x, a.y - h.y);
    if (!length || a.y === h.y) return;
    const onLine = h.x + (a.x - h.x) * ((k.y - h.y) / (a.y - h.y));
    const inward = (k.x - onLine) * (imageSide === "left" ? 1 : -1);
    if (inward / length >= VALGUS_MIN) sides.push({ side: studentSide(pose, imageSide), at: norm(body, k) });
  });
  if (!sides.length) return null;
  const text = sides.length === 2
    ? "Na foto, os dois joelhos aparecem para dentro da linha quadril–tornozelo."
    : `Na foto, o joelho ${sides[0].side} aparece para dentro da linha quadril–tornozelo.`;
  return { key: "joelhos_para_dentro", text, at: sides.length === 2 ? mid(sides[0].at, sides[1].at) : sides[0].at };
}

function headForward(body: PhotoBody): Measure | null {
  const ears = EAR.map((i) => body.landmarks[i]).filter(seen);
  const nose = body.landmarks[NOSE];
  const shoulders = pair(body, SHOULDER), hips = pair(body, HIP);
  if (!ears.length || !seen(nose) || !shoulders || !hips) return null;
  const ear = ears.sort((a, b) => (b.visibility ?? 1) - (a.visibility ?? 1))[0];
  const shoulder = mid(...shoulders), hip = mid(...hips);
  const torso = Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y);
  const facing = Math.sign(nose.x - ear.x);
  if (!torso || !facing) return null;
  const ahead = ((ear.x * body.width - shoulder.x) * facing) / torso;
  if (ahead < HEAD_FORWARD_MIN) return null;
  return { key: "cabeca_anteriorizada", text: "Na foto de lado, a orelha aparece à frente do ombro.", at: { x: ear.x, y: ear.y } };
}

/** O que dá para medir na foto. Nada aqui é diagnóstico. */
export function measurePhoto(pose: PhotoPose, body: PhotoBody): Measure[] {
  if (pose === "lateral_dir" || pose === "lateral_esq") {
    const head = headForward(body);
    return head ? [head] : [];
  }
  const out: Measure[] = [];
  const shoulders = tilt(body, pose, SHOULDER);
  if (shoulders) out.push({ key: "ombros_desnivelados", text: `Na foto, o ombro ${shoulders.side} aparece cerca de ${shoulders.deg}° mais alto.`, at: shoulders.at });
  const hips = tilt(body, pose, HIP);
  if (hips) out.push({ key: "pelve_desnivelada", text: `Na foto, o quadril ${hips.side} aparece cerca de ${hips.deg}° mais alto.`, at: hips.at });
  if (pose === "frente") {
    const knees = kneesInward(body, pose);
    if (knees) out.push(knees);
  }
  return out;
}

/** Posição aproximada quando o corpo não foi achado (o treinador arrasta). */
const FALLBACK: Record<string, Pt> = {
  cabeca_anteriorizada: { x: 0.5, y: 0.12 }, ombros_protusos: { x: 0.5, y: 0.22 }, costelas_abertas: { x: 0.5, y: 0.34 },
  lombar_acentuada: { x: 0.5, y: 0.46 }, ombros_desnivelados: { x: 0.5, y: 0.22 }, escapulas_aladas: { x: 0.5, y: 0.3 },
  pelve_desnivelada: { x: 0.5, y: 0.5 }, joelhos_para_dentro: { x: 0.5, y: 0.72 }, pes_desabados: { x: 0.5, y: 0.93 },
  pes_girados_fora: { x: 0.5, y: 0.95 },
};

export function anchorFor(key: string, body: PhotoBody | null | undefined): Pt {
  const fallback = FALLBACK[key] ?? { x: 0.5, y: 0.5 };
  if (!body) return fallback;
  const center = (idx: number[]): Pt | null => {
    const points = idx.map((i) => body.landmarks[i]).filter(seen);
    if (!points.length) return null;
    return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  };
  const shoulder = center(SHOULDER), hip = center(HIP);
  const along = (t: number) => (shoulder && hip ? lerp(shoulder, hip, t) : null);
  const at = {
    cabeca_anteriorizada: () => center(EAR), ombros_protusos: () => shoulder, ombros_desnivelados: () => shoulder,
    costelas_abertas: () => along(0.4), lombar_acentuada: () => along(0.8), escapulas_aladas: () => along(0.2),
    pelve_desnivelada: () => hip, joelhos_para_dentro: () => center(KNEE), pes_desabados: () => center(ANKLE),
    pes_girados_fora: () => center(FOOT),
  }[key]?.();
  return at ?? fallback;
}

/** Em qual foto do envio o desvio se olha (a primeira que existir). */
export function posesFor(key: string): PhotoPose[] {
  return (POSTURE_DEVIATIONS.find((d) => d.key === key)?.poses ?? []) as PhotoPose[];
}

export function manualMarker(key: string, source: string, photos: Record<string, string>, bodies: Partial<Record<PhotoPose, PhotoBody | null>>, id: string): Marker | null {
  const deviation = POSTURE_DEVIATIONS.find((d) => d.key === key);
  const pose = posesFor(key).find((p) => photos[p]);
  if (!deviation || !pose) return null;
  return {
    id, key, label: deviation.label, photo: `${source}/${pose}`, at: anchorFor(key, bodies[pose]),
    grade: "mild", origin: "manual", text: deviation.look, accepted: true,
  };
}

/**
 * Lista de sugestões de um envio: um item por desvio, na ordem do catálogo.
 * Entra o que a IA marcou para observar/investigar e o que a medida apontou.
 */
export function suggestMarkers(
  source: string,
  photos: Record<string, string>,
  bodies: Partial<Record<PhotoPose, PhotoBody | null>>,
  ai: PostureAiSuggestion | null | undefined,
): Marker[] {
  const measured = new Map<string, Measure & { pose: PhotoPose }>();
  for (const [pose, body] of Object.entries(bodies) as Array<[PhotoPose, PhotoBody | null]>) {
    if (!body) continue;
    for (const m of measurePhoto(pose, body)) if (!measured.has(m.key)) measured.set(m.key, { ...m, pose });
  }
  const out: Marker[] = [];
  for (const deviation of POSTURE_DEVIATIONS) {
    const seenByAi = ai?.items[deviation.key];
    const fromAi = seenByAi && seenByAi.grade !== "none" ? seenByAi : undefined;
    const fromPhoto = measured.get(deviation.key);
    if (!fromAi && !fromPhoto) continue;
    const pose = fromPhoto?.pose ?? posesFor(deviation.key).find((p) => photos[p]);
    if (!pose) continue;
    out.push({
      id: `${source}:${deviation.key}`,
      key: deviation.key,
      label: deviation.label,
      photo: `${source}/${pose}`,
      at: fromPhoto?.at ?? anchorFor(deviation.key, bodies[pose]),
      grade: fromAi?.grade ?? "mild",
      origin: fromAi && fromPhoto ? "ia e medida" : fromAi ? "ia" : "medida",
      text: [fromPhoto?.text, fromAi?.description && `IA: ${fromAi.description}`].filter(Boolean).join(" "),
      accepted: false,
    });
  }
  return out;
}

/**
 * Junta sugestões novas às que já estão na tela, sem desfazer o que o treinador
 * fez: aceito continua como está, arrastado fica onde ele pôs, apagado não volta.
 */
export function mergeMarkers(current: Marker[], suggested: Marker[], dismissed: Set<string>, moved: Set<string>): Marker[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const next of suggested) {
    if (dismissed.has(next.id)) continue;
    const old = byId.get(next.id);
    if (old?.accepted) continue;
    byId.set(next.id, old && moved.has(next.id) ? { ...next, at: old.at, photo: old.photo } : next);
  }
  const order = POSTURE_DEVIATIONS.map((d) => d.key);
  return [...byId.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}
