import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ExpandableTextarea } from "../ExpandableTextarea";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

describe("caixas de texto", () => {
  it("ampliar abre o mesmo texto em tela grande e edita o original", async () => {
    function H() {
      const [v, setV] = useState("Treinar até a falha");
      return <><ExpandableTextarea value={v} onChange={setV} title="Diretrizes de treino" /><span data-testid="v">{v}</span></>;
    }
    render(<H />);
    await userEvent.click(screen.getByTestId("expand-textarea"));
    const big = (await screen.findByTestId("expanded-textarea-dialog")).querySelector("textarea")!;
    expect(big).toHaveValue("Treinar até a falha");
    await userEvent.type(big, " técnica");
    expect(screen.getByTestId("v")).toHaveTextContent("Treinar até a falha técnica");
  });

  it("corretor ortográfico ligado em texto livre, desligado em senha/e-mail", () => {
    render(<><Textarea aria-label="t" /><Input aria-label="i" /><Input aria-label="e" type="email" /><Input aria-label="n" spellCheck={false} /></>);
    expect(screen.getByLabelText("t")).toHaveAttribute("spellcheck", "true");
    expect(screen.getByLabelText("i")).toHaveAttribute("spellcheck", "true");
    expect(screen.getByLabelText("e")).not.toHaveAttribute("spellcheck");
    expect(screen.getByLabelText("n")).toHaveAttribute("spellcheck", "false");
  });
});
