import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  upserts: [] as { table: string; rows: unknown }[],
  deletes: [] as { table: string; filters: unknown[] }[],
  uploads: [] as { path: string; type: string }[],
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  studentNote: null as null | { notes: string; updated_at: string },
}));

vi.mock("@/integrations/supabase/untyped", () => {
  const chain = (table: string) => {
    const filters: unknown[] = [];
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = (...a: unknown[]) => { filters.push(a); return q; };
    q.in = (...a: unknown[]) => { filters.push(a); return Promise.resolve({ error: null }); };
    q.maybeSingle = async () => (table === "coach_student_notes" ? { data: h.studentNote, error: null } : { data: null, error: null });
    q.then = (res: (v: unknown) => void) => res({ data: [], error: null });
    q.upsert = (rows: unknown) => {
      h.upserts.push({ table, rows });
      const r = { error: null, select: () => ({ maybeSingle: async () => ({ data: { notes: (rows as { notes: string }).notes, updated_at: "2026-12-05T10:00:00Z" }, error: null }) }) };
      return Object.assign(Promise.resolve({ error: null }), r);
    };
    q.delete = () => {
      const d: Record<string, unknown> = {};
      const fl: unknown[] = [];
      d.eq = (...a: unknown[]) => { fl.push(a); return d; };
      d.in = async (...a: unknown[]) => { fl.push(a); h.deletes.push({ table, filters: fl }); return { error: null }; };
      d.then = (res: (v: unknown) => void) => { h.deletes.push({ table, filters: fl }); res({ error: null }); };
      return d;
    };
    return q;
  };
  return {
    sb: {
      from: chain,
      rpc: async (fn: string, args: Record<string, unknown>) => { h.rpc.push({ fn, args }); return { error: null }; },
      storage: {
        from: () => ({
          upload: async (path: string, _b: Blob, o: { contentType: string }) => { h.uploads.push({ path, type: o.contentType }); return { error: null }; },
          createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://signed/${path}` }, error: null }),
        }),
      },
    },
  };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import {
  __resetExerciseNotes, __setExerciseNotes, audioOnExerciseChange, groupExerciseDefaults, saveExerciseDefault,
  withExerciseDefaults, type ExerciseNotesMap,
} from "@/hooks/useExerciseNotes";
import { audioExtension, baseMimeType, isExerciseAudioPath, pickRecorderMimeType, uploadExerciseAudio } from "@/lib/exerciseAudio";
import { applyDefaultToPayload, applyDefaultToTarget, planApplyDefault } from "@/lib/exerciseDefaultsApply";
import { resolveExerciseInWeek } from "@/lib/prescriptionResolve";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";
import { ExerciseAudioControl } from "../protocol-builder/ExerciseAudioControl";
import { StudentPrivateNote } from "../protocol-builder/StudentPrivateNote";
import { MobilityExerciseRow } from "@/components/student/MobilityExerciseRow";

vi.mock("@/hooks/useExerciseGif", () => ({ useExerciseGif: () => null }));

const COACH = "11111111-1111-4111-8111-111111111111";
const AUDIO_OLD = `${COACH}/old.webm`;
const AUDIO_NEW = `${COACH}/new.m4a`;
const def = (o: { notes?: string | null; audioPath?: string | null; name?: string }) =>
  ({ notes: o.notes ?? null, audioPath: o.audioPath ?? null, name: o.name ?? null, updatedAt: null });

beforeEach(() => {
  h.upserts = []; h.deletes = []; h.uploads = []; h.rpc = []; h.studentNote = null;
  vi.clearAllMocks();
  __resetExerciseNotes();
});

describe("áudio padrão: regras", () => {
  const map: ExerciseNotesMap = new Map([
    ["mob_quadril", def({ notes: "Respirar fundo", audioPath: AUDIO_OLD, name: "Mobilidade de quadril" })],
    ["mobilidade_de_quadril", def({ notes: "Respirar fundo", audioPath: AUDIO_OLD, name: "Mobilidade de quadril" })],
    ["gato_camelo", def({ audioPath: AUDIO_NEW, name: "Gato-camelo" })],
  ]);
  const quadril = { name: "Mobilidade de quadril", gifKey: "mob_quadril" };
  const gato = { name: "Gato-camelo", gifKey: "gato_camelo" };

  it("o áudio padrão acompanha o exercício; áudio gravado à mão fica", () => {
    expect(audioOnExerciseChange(map, "", null, quadril)).toBe(AUDIO_OLD);
    expect(audioOnExerciseChange(map, AUDIO_OLD, quadril, gato)).toBe(AUDIO_NEW);
    expect(audioOnExerciseChange(map, AUDIO_OLD, quadril, { name: "Prancha" })).toBe("");
    expect(audioOnExerciseChange(map, `${COACH}/meu.webm`, quadril, gato)).toBeNull();
  });

  it("ao adicionar, completa só obs e áudio vazios", () => {
    expect(withExerciseDefaults({ ...quadril, notes: "", audioPath: "" }, map)).toMatchObject({ notes: "Respirar fundo", audioPath: AUDIO_OLD });
    expect(withExerciseDefaults({ ...quadril, notes: "Minha obs" }, map)).toMatchObject({ notes: "Minha obs", audioPath: AUDIO_OLD });
  });

  it("a lista agrupa as chaves do mesmo exercício", () => {
    const groups = groupExerciseDefaults(map);
    expect(groups.map((g) => [g.name, g.keys.length])).toEqual([["Gato-camelo", 1], ["Mobilidade de quadril", 2]]);
  });

  it("salvar só a obs mantém o áudio padrão; tirar a obs com áudio não apaga a linha", async () => {
    __setExerciseNotes(COACH, { mob_quadril: { notes: "Antiga", audioPath: AUDIO_OLD, name: "Mobilidade de quadril" } });
    await saveExerciseDefault(COACH, { ex: quadril, notes: "Nova" });
    expect(h.upserts.at(-1)!.rows).toEqual([
      expect.objectContaining({ exercise_key: "mob_quadril", notes: "Nova", audio_path: AUDIO_OLD }),
      expect.objectContaining({ exercise_key: "mobilidade_de_quadril", notes: "Nova", audio_path: AUDIO_OLD }),
    ]);
    await saveExerciseDefault(COACH, { ex: quadril, notes: null });
    expect(h.upserts.at(-1)!.rows).toEqual([
      expect.objectContaining({ notes: null, audio_path: AUDIO_OLD }),
      expect.objectContaining({ notes: null, audio_path: AUDIO_OLD }),
    ]);
    expect(h.deletes).toHaveLength(0);
    await saveExerciseDefault(COACH, { ex: quadril, audioPath: null });
    expect(h.deletes.at(-1)!.table).toBe("coach_exercise_notes");
  });
});

describe("arquivo de áudio", () => {
  it("escolhe o formato que toca em todo lugar e grava no caminho do coach", async () => {
    expect(pickRecorderMimeType((t) => t === "audio/webm;codecs=opus" || t === "audio/mp4")).toBe("audio/webm;codecs=opus");
    expect(pickRecorderMimeType((t) => t.startsWith("audio/mp4"))).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(baseMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(audioExtension("audio/mp4")).toBe("m4a");
    const path = await uploadExerciseAudio(COACH, new Blob(["x"], { type: "audio/webm;codecs=opus" }));
    expect(path.startsWith(`${COACH}/`)).toBe(true);
    expect(isExerciseAudioPath(path)).toBe(true);
    expect(h.uploads[0]).toEqual({ path, type: "audio/webm" });
    await expect(uploadExerciseAudio(COACH, new Blob([], { type: "audio/webm" }))).rejects.toThrow(/vazio/);
  });

  it("protocolo guarda o áudio; na semana em que o exercício é trocado, não toca", () => {
    const p = ProtocolPayloadSchema.parse({ setup: { split: "A", mealsCount: 4, carbCycle: false }, workouts: [{ key: "A", exercises: [{ name: "Agachamento", audioPath: AUDIO_NEW }] }] });
    expect(p.workouts[0].exercises[0].audioPath).toBe(AUDIO_NEW);
    const ex = { __id: "e1", name: "Agachamento", gifKey: "agach", audioPath: AUDIO_NEW, sets: "3", reps: "10" };
    const per = { enabled: true, weeks: [{}], overrides: { "0": { e1: { exerciseId: "e1", name: "Leg press", gifKey: "leg" } } } };
    expect((resolveExerciseInWeek(ex, per as never, 0, "A", 0) as { audioPath?: string }).audioPath).toBeUndefined();
    expect((resolveExerciseInWeek(ex, { enabled: false } as never, 0, "A", 0) as { audioPath?: string }).audioPath).toBe(AUDIO_NEW);
  });
});

describe("aplicar aos treinos ativos", () => {
  const change = { keys: ["mob_quadril", "mobilidade_de_quadril"], oldNotes: "Antiga", newNotes: "Nova", oldAudio: null, newAudio: AUDIO_NEW };
  const payload = (notes: string, audioPath?: string) => ({
    setup: { split: "A", mealsCount: 4, carbCycle: false },
    weekDays: { seg: "A" },
    workouts: [{ key: "A", exercises: [
      { name: "Mobilidade de quadril", gifKey: "mob_quadril", notes, ...(audioPath ? { audioPath } : {}) },
      { name: "Supino reto", notes: "" },
    ] }],
  });

  it("muda só onde a obs está vazia ou igual à antiga; o escrito à mão fica", () => {
    expect(applyDefaultToPayload(payload(""), change).count).toBe(1);
    expect(applyDefaultToPayload(payload("Antiga"), change).payload).toMatchObject({ workouts: [{ exercises: [{ notes: "Nova", audioPath: AUDIO_NEW }, { notes: "" }] }] });
    const manual = applyDefaultToPayload(payload("Cuidado com o joelho", `${COACH}/meu.webm`), change);
    expect(manual.count).toBe(0);
  });

  it("prévia: só protocolos ativos; com rascunho aberto, vai para o rascunho", async () => {
    const tables: Record<string, unknown[]> = {
      coach_students: [{ student_id: "s1" }, { student_id: "s2" }, { student_id: "s3" }],
      protocols: [
        { id: "p1", student_id: "s1", payload: payload(""), revision: 4, name: "Prot A", active: true },
        { id: "p2", student_id: "s2", payload: payload(""), revision: 2, name: "Prot B", active: true },
        { id: "p3", student_id: "s3", payload: payload(""), revision: 1, name: "Prot C", active: false },
      ],
      protocol_drafts: [{ protocol_id: "p2", payload: payload("Antiga") }],
      profiles: [{ user_id: "s1", full_name: "Ana" }, { user_id: "s2", full_name: "Bia" }],
    };
    const client = {
      from: (t: string) => {
        const q: Record<string, unknown> = {};
        const done = () => Promise.resolve({ data: tables[t] ?? [], error: null });
        for (const m of ["select", "eq", "in", "order"]) q[m] = () => Object.assign(done(), q);
        return q;
      },
      rpc: async (fn: string, args: Record<string, unknown>) => { h.rpc.push({ fn, args }); return { error: null }; },
    };
    const targets = await planApplyDefault(COACH, change, client);
    expect(targets.map((t) => [t.name, t.mode, t.count])).toEqual([["Ana", "publish", 1], ["Bia", "draft", 1]]);
    const r1 = await applyDefaultToTarget(COACH, targets[0], client);
    const r2 = await applyDefaultToTarget(COACH, targets[1], client);
    expect(r1.ok && r2.ok).toBe(true);
    expect(h.rpc.map((c) => [c.args.p_student_id, c.args.p_as_draft, c.args.p_expected_revision])).toEqual([["s1", false, 4], ["s2", true, 2]]);
  });
});

const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrap = (ui: ReactNode) => render(<QueryClientProvider client={qc()}>{ui}</QueryClientProvider>);

describe("microfone do exercício no construtor", () => {
  it("linha com áudio: ouvir, tirar deste aluno e salvar como padrão", async () => {
    __setExerciseNotes(COACH, {});
    function Row() {
      const [p, setP] = useState<string | null>(AUDIO_NEW);
      return <><ExerciseAudioControl coachId={COACH} exercise={{ name: "Agachamento", gifKey: "agach" }} audioPath={p} onChange={setP} /><span data-testid="val">{p ?? "nenhum"}</span></>;
    }
    render(<Row />);
    const btn = screen.getByTestId("exercise-audio-button");
    expect(btn.getAttribute("data-state-audio")).toBe("custom");
    await userEvent.click(btn);
    await userEvent.click(await screen.findByTestId("audio-save-default"));
    await waitFor(() => expect(h.upserts.at(-1)!.rows).toEqual([
      expect.objectContaining({ exercise_key: "agach", audio_path: AUDIO_NEW, notes: null }),
      expect.objectContaining({ exercise_key: "agachamento", audio_path: AUDIO_NEW, notes: null }),
    ]));
    await userEvent.click(screen.getByTestId("audio-remove-row"));
    expect(screen.getByTestId("val").textContent).toBe("nenhum");
  });

  it("campo sem áudio e com padrão: um clique usa o áudio padrão", async () => {
    __setExerciseNotes(COACH, { agach: { audioPath: AUDIO_OLD, name: "Agachamento" } });
    const onChange = vi.fn();
    render(<ExerciseAudioControl coachId={COACH} exercise={{ name: "Agachamento", gifKey: "agach" }} audioPath={null} onChange={onChange} />);
    const btn = screen.getByTestId("exercise-audio-button");
    expect(btn.getAttribute("data-state-audio")).toBe("empty-with-default");
    await userEvent.click(btn);
    await userEvent.click(await screen.findByTestId("audio-use-default"));
    expect(onChange).toHaveBeenCalledWith(AUDIO_OLD);
  });

  it("sem nome de exercício não aparece o microfone", () => {
    render(<ExerciseAudioControl coachId={COACH} exercise={{ name: "" }} audioPath={null} onChange={() => {}} />);
    expect(screen.queryByTestId("exercise-audio-button")).toBeNull();
  });
});

describe("aluno ouve o áudio", () => {
  it("card de mobilidade mostra o botão e pede o link só ao tocar", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    render(<MobilityExerciseRow ex={{ name: "Mobilidade de quadril", notes: "Respirar fundo", audioPath: AUDIO_NEW }} />);
    const btn = screen.getByTestId("exercise-audio-player");
    expect(btn.getAttribute("data-state")).toBe("idle");
    await userEvent.click(btn);
    await waitFor(() => expect(btn.getAttribute("data-state")).toBe("playing"));
    expect(play).toHaveBeenCalled();
    play.mockRestore();
  });
});

describe("nota privada do aluno", () => {
  it("cria, mostra e apaga — tabela só do coach", async () => {
    wrap(<StudentPrivateNote coachId={COACH} studentId="s1" />);
    await userEvent.click(await screen.findByTestId("student-private-note-add"));
    await userEvent.type(screen.getByTestId("student-private-note-input"), "Hérnia L4-L5: sem carga axial pesada");
    await userEvent.click(screen.getByTestId("student-private-note-save"));
    await waitFor(() => expect(h.upserts.at(-1)).toEqual({
      table: "coach_student_notes",
      rows: { coach_id: COACH, student_id: "s1", notes: "Hérnia L4-L5: sem carga axial pesada" },
    }));
    expect(await screen.findByTestId("student-private-note")).toHaveTextContent("Hérnia L4-L5");
    expect(screen.getByTestId("student-private-note")).toHaveTextContent("só você vê");
    await userEvent.click(screen.getByTestId("student-private-note-edit"));
    await userEvent.click(screen.getByRole("button", { name: /Apagar/ }));
    await waitFor(() => expect(h.deletes.at(-1)!.table).toBe("coach_student_notes"));
    expect(await screen.findByTestId("student-private-note-add")).toBeInTheDocument();
  });

  it("nota que já existe aparece ao abrir o aluno", async () => {
    h.studentNote = { notes: "Volta de viagem dia 12", updated_at: "2026-12-01T12:00:00Z" };
    wrap(<StudentPrivateNote coachId={COACH} studentId="s2" />);
    expect(await screen.findByTestId("student-private-note")).toHaveTextContent("Volta de viagem dia 12");
    await act(async () => {});
  });
});
