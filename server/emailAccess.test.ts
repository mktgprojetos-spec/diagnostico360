import { describe, expect, it } from "vitest";
import { safeNext } from "./emailAccess";

describe("safeNext", () => {
  it("só aceita caminhos internos", () => {
    expect(safeNext("/comecar")).toBe("/comecar");
    expect(safeNext("/relatorio/12?x=1")).toBe("/relatorio/12?x=1");
    expect(safeNext("https://malicioso.com")).toBe("/app");
    expect(safeNext("//malicioso.com")).toBe("/app");
    expect(safeNext("/\\malicioso.com")).toBe("/app");
    expect(safeNext(undefined)).toBe("/app");
  });
});
