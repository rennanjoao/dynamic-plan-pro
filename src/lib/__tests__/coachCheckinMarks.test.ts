import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  results: [] as Array<{ data: unknown; error: { message: string } | null }>,
  calls: [] as Array<[string, unknown[]]>,
}));

vi.mock("@/integrations/supabase/untyped", () => {
  const chain = () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "in", "eq", "or", "order", "limit", "update"]) {
      q[m] = (...args: unknown[]) => { h.calls.push([m, args]); return q; };
    }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(h.results.shift() ?? { data: [], error: null }).then(ok);
    return q;
  };
  return { sb: { from: (t: string) => { h.calls.push(["from", [t]]); return chain(); } } };
});

import { activeSnooze, fetchCheckinMarks, markCheckinsHandled } from "@/lib/coachCheckinMarks";
import { fetchRecentCheckins } from "@/lib/recentCheckins";

beforeEach(() => { h.results.length = 0; h.calls.length = 0; });

describe("marcas do coach no check-in", () => {
  it("adiamento vale até o próprio dia e some depois", () => {
    expect(activeSnooze("2026-12-28", "2026-12-28")).toBe("2026-12-28");
    expect(activeSnooze("2026-12-27", "2026-12-28")).toBeNull();
    expect(activeSnooze(null, "2026-12-28")).toBeNull();
  });

  it("devolve o respondido pelo protocolo e ignora adiamento vencido", async () => {
    h.results.push({ data: [
      { student_id: "a", feedback_handled_at: "2026-12-20T10:00:00Z", feedback_snoozed_until: "2999-01-01" },
      { student_id: "b", feedback_handled_at: null, feedback_snoozed_until: "2000-01-01" },
    ], error: null });
    const marks = await fetchCheckinMarks(["a", "b"], "coach");
    expect(marks.get("a")).toEqual({ handledAt: "2026-12-20T10:00:00Z", snoozedUntil: "2999-01-01" });
    expect(marks.get("b")).toEqual({ handledAt: null, snoozedUntil: null });
    expect(h.calls).toContainEqual(["eq", ["coach_id", "coach"]]);
  });

  it("sem as colunas no banco a leitura volta vazia e a gravação avisa o erro", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.results.push({ data: null, error: { message: "column does not exist" } });
    expect((await fetchCheckinMarks(["a"])).size).toBe(0);
    h.results.push({ data: null, error: { message: "column does not exist" } });
    expect(await markCheckinsHandled("coach", "a", "2026-12-20T10:00:00Z")).toBe("column does not exist");
    h.results.push({ data: null, error: null });
    expect(await markCheckinsHandled("coach", "a", "2026-12-20T10:00:00Z")).toBeNull();
    vi.restoreAllMocks();
  });
});

describe("check-ins recentes de vários alunos", () => {
  const row = (student_id: string) => ({ student_id, submitted_at: "2026-12-20T10:00:00Z" });

  it("busca de novo quem ficou de fora quando um aluno enche o teto", async () => {
    h.results.push({ data: [row("a"), row("a"), row("a"), row("a"), row("a"), row("a")], error: null });
    h.results.push({ data: [row("b")], error: null });
    const rows = await fetchRecentCheckins(["a", "b"], "coach");
    expect(rows.map((r) => r.student_id)).toContain("b");
    expect(h.calls.filter(([m]) => m === "in").map(([, a]) => a[1])).toEqual([["a", "b"], ["b"]]);
  });

  it("uma consulta só quando o teto não estoura", async () => {
    h.results.push({ data: [row("a")], error: null });
    await fetchRecentCheckins(["a", "b"], "coach");
    expect(h.calls.filter(([m]) => m === "from")).toHaveLength(1);
  });
});
