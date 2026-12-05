// src/lib/exerciseAudio.ts
//
// Áudio do coach por exercício. Arquivos no bucket privado `exercise-audio`,
// caminho <coach_id>/<uuid>.<ext>. O exercício guarda só o caminho
// (`audioPath`); para tocar, o app pede um link assinado (o coach e os alunos
// dele têm permissão de leitura no banco).
//
// Os arquivos não são apagados quando o coach troca ou remove o áudio de uma
// linha: o mesmo arquivo pode estar em treinos já publicados de outros alunos.

import { sb } from "@/integrations/supabase/untyped";

export const EXERCISE_AUDIO_BUCKET = "exercise-audio";
export const EXERCISE_AUDIO_MAX_SECONDS = 120;
export const EXERCISE_AUDIO_MAX_BYTES = 5 * 1024 * 1024;

// AAC em MP4 toca em tudo; WebM/Opus toca no Chrome/Android e no iPhone (iOS 17.4+).
const RECORDER_TYPES = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
];

/** Melhor formato que o navegador grava (ou "" para deixar o navegador escolher). */
export function pickRecorderMimeType(isSupported: (t: string) => boolean = (t) => {
  try { return typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t); } catch { return false; }
}): string {
  return RECORDER_TYPES.find((t) => isSupported(t)) ?? "";
}

/** "audio/webm;codecs=opus" → "audio/webm" (o banco aceita audio/*, sem parâmetros). */
export function baseMimeType(mime: string | null | undefined): string {
  const base = String(mime ?? "").split(";")[0].trim().toLowerCase();
  return base.startsWith("audio/") ? base : base === "video/webm" ? "audio/webm" : base === "video/mp4" ? "audio/mp4" : "";
}

export function audioExtension(mime: string): string {
  const base = baseMimeType(mime);
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "audio/m4a" || base === "audio/aac") return "m4a";
  if (base === "audio/mpeg" || base === "audio/mp3") return "mp3";
  if (base === "audio/ogg") return "ogg";
  if (base === "audio/wav" || base === "audio/x-wav" || base === "audio/wave") return "wav";
  return "webm";
}

/** Só aceita caminhos do bucket do jeito que o app grava. */
export function isExerciseAudioPath(path: unknown): path is string {
  return typeof path === "string" && /^[0-9a-f-]{36}\/[\w.-]+\.(m4a|mp3|ogg|wav|webm)$/i.test(path);
}

function describeStorageError(error: { message?: string; statusCode?: string | number } | null | undefined): string {
  const msg = String(error?.message ?? "");
  if (/bucket not found/i.test(msg)) return "O espaço dos áudios ainda não existe no banco. Falta rodar o SQL de atualização.";
  if (/row-level security|unauthorized|403/i.test(msg)) return "Sem permissão para salvar o áudio. Falta rodar o SQL de atualização?";
  if (/mime|type/i.test(msg)) return "Formato de áudio não aceito. Grave de novo ou envie um arquivo .m4a/.mp3.";
  if (/size|large/i.test(msg)) return "Áudio grande demais (máximo 5 MB, cerca de 2 minutos).";
  return msg ? `Não foi possível salvar o áudio: ${msg}` : "Não foi possível salvar o áudio.";
}

/** Envia o áudio do coach e devolve o caminho para guardar no exercício. */
export async function uploadExerciseAudio(coachId: string, blob: Blob, mimeHint?: string): Promise<string> {
  if (!coachId) throw new Error("Coach não identificado.");
  if (!blob.size) throw new Error("O áudio ficou vazio. Grave de novo.");
  if (blob.size > EXERCISE_AUDIO_MAX_BYTES) throw new Error("Áudio grande demais (máximo 5 MB, cerca de 2 minutos).");
  const contentType = baseMimeType(mimeHint || blob.type) || "audio/webm";
  const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const path = `${coachId}/${id}.${audioExtension(contentType)}`;
  const { error } = await sb.storage.from(EXERCISE_AUDIO_BUCKET).upload(path, blob, { contentType, upsert: false, cacheControl: "31536000" });
  if (error) throw new Error(describeStorageError(error));
  return path;
}

// Links assinados valem 6 h; reaproveita por 5 h.
const SIGNED_TTL = 6 * 3600;
const REUSE_MS = 5 * 3600 * 1000;
const urlCache = new Map<string, { url: string; at: number }>();

export async function getExerciseAudioUrl(path: string): Promise<string> {
  const hit = urlCache.get(path);
  if (hit && Date.now() - hit.at < REUSE_MS) return hit.url;
  const { data, error } = await sb.storage.from(EXERCISE_AUDIO_BUCKET).createSignedUrl(path, SIGNED_TTL);
  if (error || !data?.signedUrl) throw new Error("Não deu para carregar o áudio agora. Tente de novo.");
  urlCache.set(path, { url: data.signedUrl, at: Date.now() });
  return data.signedUrl;
}

/** Só para testes. */
export function __resetExerciseAudioCache() { urlCache.clear(); }

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
