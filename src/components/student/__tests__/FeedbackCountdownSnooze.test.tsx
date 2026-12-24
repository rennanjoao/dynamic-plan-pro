import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/integrations/supabase/client", () => {
  const longAgo = new Date(Date.now() - 19 * 86_400_000).toISOString();
  const chain = (data: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "not", "order", "limit"]) q[m] = () => q;
    q.maybeSingle = () => Promise.resolve({ data, error: null });
    return q;
  };
  return {
    supabase: {
      from: (t: string) => chain(t === "check_ins" ? { submitted_at: longAgo } : { student_first_viewed_at: longAgo }),
    },
  };
});

import FeedbackCountdownAlert from "@/components/student/FeedbackCountdownAlert";

const view = (snoozedUntil: string | null) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <FeedbackCountdownAlert userId="u1" dismissed={[]} onDismiss={() => {}} snoozedUntil={snoozedUntil} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("card de atraso do aluno", () => {
  it("cobra depois de 19 dias sem adiamento", async () => {
    view(null);
    expect(await screen.findByText("Feedback em atraso crítico")).toBeTruthy();
  });

  it("não cobra enquanto o coach adiou", async () => {
    const { container } = view("2999-01-01");
    await new Promise((r) => setTimeout(r, 30));
    expect(container.textContent).toBe("");
  });
});
