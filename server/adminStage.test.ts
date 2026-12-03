import { describe, expect, it } from "vitest";
import { stageOf } from "@shared/adminStage";

describe("etapas da fila do painel", () => {
  it("separa quem responde, quem parou no pagamento, o que analisar e o que já foi liberado", () => {
    expect(stageOf({ status: "draft", paymentStatus: "pending" })).toBe("answering");
    expect(stageOf({ status: "draft", paymentStatus: "paid" })).toBe("answering");
    expect(stageOf({ status: "submitted", paymentStatus: "pending" })).toBe("awaiting_payment");
    expect(stageOf({ status: "submitted", paymentStatus: "paid" })).toBe("to_review");
    expect(stageOf({ status: "in_review", paymentStatus: "paid" })).toBe("to_review");
    expect(stageOf({ status: "approved", paymentStatus: "paid" })).toBe("released");
  });
});
