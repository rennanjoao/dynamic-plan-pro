/**
 * Microfone do exercício no construtor: o coach grava (ou envia) um áudio curto
 * e o aluno ouve no card do exercício. Pode virar o áudio padrão do exercício:
 * aí vem junto sempre que o exercício entrar no treino de qualquer aluno
 * (só novos treinos, como a observação padrão).
 */
import { useRef, useState } from "react";
import { AudioLines, Check, Mic, Square, Trash2, Upload, BookmarkCheck, BookmarkX, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ExerciseAudioPlayer } from "@/components/shared/ExerciseAudioPlayer";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { findSavedAudio, useExerciseNotes, useSaveExerciseDefault, type ExerciseIdentity } from "@/hooks/useExerciseNotes";
import { EXERCISE_AUDIO_MAX_BYTES, EXERCISE_AUDIO_MAX_SECONDS, formatAudioTime, uploadExerciseAudio } from "@/lib/exerciseAudio";

const SCOPE = "vem junto ao adicionar este exercício para qualquer aluno (só novos treinos)";

export function ExerciseAudioRecorder({
  coachId, exerciseName, hasDefault, onSaved, onCancel, defaultChecked,
}: {
  coachId: string;
  exerciseName: string;
  hasDefault: boolean;
  /** Chamado com o caminho já enviado e se o coach marcou "usar como padrão". */
  onSaved: (path: string, asDefault: boolean) => Promise<void> | void;
  onCancel?: () => void;
  /** Mostra a caixa "usar como padrão" (a tela de gestão sempre grava o padrão). */
  defaultChecked?: boolean | null;
}) {
  const rec = useAudioRecorder(EXERCISE_AUDIO_MAX_SECONDS);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [asDefault, setAsDefault] = useState(defaultChecked ?? !hasDefault);
  const [busy, setBusy] = useState(false);

  const take: Blob | null = file ?? rec.blob;
  const takeUrl = fileUrl ?? rec.url;

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("audio/") && !/\.(m4a|mp3|ogg|wav|webm|aac)$/i.test(f.name)) {
      toast.error("Escolha um arquivo de áudio (.m4a, .mp3, .ogg, .wav).");
      return;
    }
    if (f.size > EXERCISE_AUDIO_MAX_BYTES) { toast.error("Áudio grande demais (máximo 5 MB, cerca de 2 minutos)."); return; }
    rec.reset();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFile(f);
    setFileUrl(URL.createObjectURL(f));
  };
  const discard = () => {
    rec.reset();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFile(null); setFileUrl(null);
  };

  const confirm = async () => {
    if (!take) return;
    setBusy(true);
    try {
      const path = await uploadExerciseAudio(coachId, take, file?.type || take.type);
      await onSaved(path, defaultChecked === null ? false : asDefault);
      discard();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Não foi possível salvar o áudio.");
    } finally {
      setBusy(false);
    }
  };

  const recording = rec.state === "recording" || rec.state === "starting";
  return (
    <div className="space-y-2" data-testid="exercise-audio-recorder">
      {!take && (
        <div className="flex items-center gap-2">
          {recording ? (
            <Button type="button" size="sm" variant="destructive" className="h-8 gap-1.5" onClick={rec.stop} data-testid="audio-stop">
              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Parar
            </Button>
          ) : (
            <Button type="button" size="sm" className="h-8 gap-1.5" onClick={() => void rec.start()} data-testid="audio-record">
              <Mic className="w-3.5 h-3.5" aria-hidden="true" /> Gravar
            </Button>
          )}
          {recording ? (
            <span className="inline-flex items-center gap-1.5 text-xs tabular-nums" aria-live="polite">
              <span className="h-2 w-2 rounded-full bg-destructive motion-safe:animate-pulse" aria-hidden="true" />
              {formatAudioTime(rec.seconds)} / {formatAudioTime(EXERCISE_AUDIO_MAX_SECONDS)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary underline-offset-2 hover:underline"
            >
              <Upload className="w-3 h-3" aria-hidden="true" /> ou enviar um arquivo
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,.m4a,.mp3,.ogg,.wav,.webm,.aac"
            className="hidden"
            onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
            data-testid="audio-file-input"
          />
        </div>
      )}
      {!take && !recording && (
        <p className="text-[11px] text-muted-foreground">
          Até {formatAudioTime(EXERCISE_AUDIO_MAX_SECONDS)}. Fale como você explicaria ao lado do aluno: respiração, amplitude, o que sentir.
        </p>
      )}
      {rec.error && <p className="text-[11px] text-destructive" role="alert">{rec.error}</p>}

      {take && takeUrl && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <ExerciseAudioPlayer src={takeUrl} label={file ? file.name.slice(0, 28) : "Ouvir gravação"} tone="compact" testId="audio-take-player" />
            <button type="button" onClick={discard} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground" disabled={busy}>
              <RotateCcw className="w-3 h-3" aria-hidden="true" /> Gravar de novo
            </button>
          </div>
          {defaultChecked !== null && (
            <label className="flex items-start gap-2 text-[11px] leading-snug cursor-pointer">
              <Checkbox checked={asDefault} onCheckedChange={(v) => setAsDefault(v === true)} className="mt-0.5" data-testid="audio-as-default" />
              <span>
                Usar como áudio padrão de <b>{exerciseName}</b>: {SCOPE}.
                {hasDefault && " Substitui o padrão atual."}
              </span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            {onCancel && <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => { discard(); onCancel(); }} disabled={busy}>Cancelar</Button>}
            <Button type="button" size="sm" className="h-8 gap-1.5" onClick={() => void confirm()} disabled={busy} data-testid="audio-confirm">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> {busy ? "Salvando…" : "Usar este áudio"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExerciseAudioControl({
  coachId, exercise, audioPath, onChange, className,
}: {
  coachId: string | null;
  exercise: ExerciseIdentity;
  audioPath: string | null | undefined;
  onChange: (path: string | null) => void;
  className?: string;
}) {
  const { data: defaults } = useExerciseNotes(coachId);
  const saveDefault = useSaveExerciseDefault(coachId);
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const name = String(exercise.name ?? "").trim();
  const current = audioPath || null;
  const savedDefault = findSavedAudio(defaults, exercise);
  const isDefault = !!current && current === savedDefault;

  if (!coachId || !name) return null;

  const persistDefault = (path: string | null, previous: string | null, done: string) =>
    saveDefault.mutate({ ex: exercise, audioPath: path }, {
      onSuccess: () => toast.success(done, {
        action: { label: "Desfazer", onClick: () => saveDefault.mutate({ ex: exercise, audioPath: previous }) },
      }),
      onError: (e) => toast.error(e instanceof Error && e.message ? e.message : "Não foi possível salvar o áudio padrão."),
    });

  const onSaved = async (path: string, asDefault: boolean) => {
    onChange(path);
    setRecording(false);
    if (asDefault) {
      await new Promise<void>((resolve) => saveDefault.mutate({ ex: exercise, audioPath: path }, {
        onSuccess: () => { toast.success(`Áudio salvo e marcado como padrão de "${name}": ${SCOPE}.`); resolve(); },
        onError: (e) => { toast.error(e instanceof Error && e.message ? e.message : "O áudio ficou neste aluno, mas não deu para salvar como padrão."); resolve(); },
      }));
    } else {
      toast.success(`Áudio salvo em "${name}" para este aluno.`);
    }
  };

  const state = current ? (isDefault ? "default" : "custom") : savedDefault ? "empty-with-default" : "none";
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setRecording(false); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            current ? "text-primary" : "text-muted-foreground/70 hover:text-primary",
            className,
          )}
          title={current ? "Áudio do exercício (o aluno ouve no card)" : savedDefault ? "Há um áudio padrão para este exercício" : "Gravar um áudio para o aluno"}
          aria-label={current ? "Áudio do exercício" : "Gravar áudio do exercício"}
          data-testid="exercise-audio-button"
          data-state-audio={state}
        >
          {current
            ? <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
            : (
              <span className="relative inline-flex">
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                {savedDefault && <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />}
              </span>
            )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3 space-y-3" data-testid="exercise-audio-popover">
        <div>
          <p className="text-xs font-semibold">Áudio do exercício</p>
          <p className="text-[11px] text-muted-foreground truncate">{name} · o aluno ouve no card do exercício</p>
        </div>

        {current && !recording && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <ExerciseAudioPlayer path={current} label="Ouvir" tone="compact" />
              {isDefault && (
                <span className="inline-flex items-center gap-1 text-[11px] text-primary"><BookmarkCheck className="w-3 h-3" aria-hidden="true" /> áudio padrão</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setRecording(true)}>
                <Mic className="w-3 h-3" aria-hidden="true" /> Gravar outro
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => { onChange(null); toast.success(`Áudio tirado de "${name}" neste aluno.`); }} data-testid="audio-remove-row">
                <Trash2 className="w-3 h-3" aria-hidden="true" /> Tirar deste aluno
              </Button>
              {isDefault ? (
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1 text-destructive hover:text-destructive" disabled={saveDefault.isPending}
                  onClick={() => persistDefault(null, savedDefault, `Áudio padrão de "${name}" removido. Ele continua neste aluno.`)} data-testid="audio-remove-default">
                  <BookmarkX className="w-3 h-3" aria-hidden="true" /> Remover o padrão
                </Button>
              ) : (
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs gap-1" disabled={saveDefault.isPending}
                  onClick={() => persistDefault(current, savedDefault, `Áudio padrão de "${name}" salvo: ${SCOPE}.`)} data-testid="audio-save-default">
                  <BookmarkCheck className="w-3 h-3" aria-hidden="true" /> Salvar como padrão
                </Button>
              )}
            </div>
          </div>
        )}

        {!current && savedDefault && !recording && (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-2 space-y-2">
            <p className="text-[11px]">Este exercício tem um áudio padrão.</p>
            <div className="flex items-center gap-2 flex-wrap">
              <ExerciseAudioPlayer path={savedDefault} label="Ouvir" tone="compact" />
              <Button type="button" size="sm" className="h-7 text-xs" onClick={() => { onChange(savedDefault); toast.success(`Áudio padrão colocado em "${name}".`); }} data-testid="audio-use-default">
                Usar o áudio padrão
              </Button>
            </div>
          </div>
        )}

        {(!current || recording) && (
          <ExerciseAudioRecorder
            coachId={coachId}
            exerciseName={name}
            hasDefault={!!savedDefault}
            onSaved={onSaved}
            onCancel={current ? () => setRecording(false) : undefined}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

export default ExerciseAudioControl;
