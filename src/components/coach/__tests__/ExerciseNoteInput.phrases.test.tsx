import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

vi.mock("@/hooks/useExerciseNotes", () => ({
  EXERCISE_NOTE_MAX: 300,
  findSavedNote: () => null,
  useExerciseNotes: () => ({ data: [] }),
  useSaveExerciseNote: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../protocol-builder/ExerciseAudioControl", () => ({ ExerciseAudioControl: () => null }));

import { ExerciseNoteInput } from "../protocol-builder/ExerciseNoteInput";

function Field() {
  const [value, setValue] = useState("");
  return <ExerciseNoteInput coachId="c" exercise={{ name: "Supino" }} value={value} onChange={setValue} />;
}

describe("frases prontas na observação", () => {
  it("só aparecem com o campo em uso, somam ao texto e não se repetem", async () => {
    render(<><Field /><button type="button">fora</button></>);
    expect(screen.queryByTestId("note-phrases")).toBeNull();
    const input = screen.getByLabelText("Observação");
    await userEvent.click(input);
    await userEvent.click(screen.getByRole("button", { name: "2 séries de reconhecimento" }));
    await userEvent.click(screen.getByRole("button", { name: "Descida controlada" }));
    expect(screen.getByLabelText("Observação")).toHaveValue("2 séries de reconhecimento. Descida controlada");
    expect(screen.queryByRole("button", { name: "Descida controlada" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "fora" }));
    expect(screen.queryByTestId("note-phrases")).toBeNull();
  });
});
