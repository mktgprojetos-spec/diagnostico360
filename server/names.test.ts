import { describe, expect, it } from "vitest";
import { firstNameOf } from "@shared/names";

describe("firstNameOf", () => {
  it("ignora prefixos e formata o nome", () => {
    expect(firstNameOf("Eu - Lívia Eduarda Tridico Pereira")).toBe("Lívia");
    expect(firstNameOf("Sou a Maria Silva")).toBe("Maria");
    expect(firstNameOf("Dra. Ana Souza")).toBe("Ana");
    expect(firstNameOf("  JOÃO  ")).toBe("João");
    expect(firstNameOf("")).toBe("");
    expect(firstNameOf(null)).toBe("");
  });
});
