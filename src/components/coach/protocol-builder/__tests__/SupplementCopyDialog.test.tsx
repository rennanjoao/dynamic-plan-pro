import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/integrations/supabase/untyped", () => ({ sb: {} }));
const s = (name: string, extra: Record<string, unknown> = {}) => ({ name, dose: "1 dose", timing: "Manhã", notes: "", ...extra }) as never;
vi.mock("@/lib/supplementCopy", async (orig) => {
  const s = (name: string, extra: Record<string, unknown> = {}) => ({ name, dose: "1 dose", timing: "Manhã", notes: "", ...extra }) as never;
  const real = await orig<typeof import("@/lib/supplementCopy")>();
  return { ...real, loadStudentsWithSupplements: vi.fn(async () => [{ studentId: "s1", name: "Bia", fromDraft: false, combos: [], supplements: [s("Creatina", { dose: "5 g" }), s("Whey")] }]) };
});

describe("janela de copiar", () => {
  it("escolhe o aluno, já desmarca o que o aluno aberto tem e copia", async () => {
    const { SupplementCopyDialog } = await import("@/components/coach/protocol-builder/SupplementCopyDialog");
    const onConfirm = vi.fn();
    render(<SupplementCopyDialog open onOpenChange={() => {}} coachId="c1" studentId="me" current={[s("Whey")]} onConfirm={onConfirm} />);
    await userEvent.click(await screen.findByTestId("supplement-copy-student"));
    expect(screen.getByText(/este aluno já tem/)).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("supplement-copy-confirm"));
    await waitFor(() => expect(onConfirm).toHaveBeenCalled());
    const [src, picked, mode] = onConfirm.mock.calls[0];
    expect(src.name).toBe("Bia");
    expect([...picked]).toEqual([0]);
    expect(mode).toBe("add");
  });
});
