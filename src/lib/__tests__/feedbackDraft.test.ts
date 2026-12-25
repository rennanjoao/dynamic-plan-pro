import { beforeEach, describe, expect, it } from "vitest";
import { loadFeedbackDraft, saveFeedbackDraft } from "@/lib/feedbackDraft";

beforeEach(() => localStorage.clear());

describe("rascunho do feedback", () => {
  it("guarda por check-in e apaga quando fica vazio ou igual ao salvo", () => {
    saveFeedbackDraft("c1", "Ótima quinzena", null);
    expect(loadFeedbackDraft("c1")).toBe("Ótima quinzena");
    expect(loadFeedbackDraft("c2")).toBeNull();
    saveFeedbackDraft("c1", "Ótima quinzena ", "Ótima quinzena");
    expect(loadFeedbackDraft("c1")).toBeNull();
    saveFeedbackDraft("c1", "x", null);
    saveFeedbackDraft("c1", "  ", null);
    expect(loadFeedbackDraft("c1")).toBeNull();
  });
});
