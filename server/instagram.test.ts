import { describe, expect, it } from "vitest";
import { instagramHandle, normalizeInstagram } from "@shared/instagram";

describe("Instagram", () => {
  it("aceita @perfil, perfil, instagram.com/perfil e o link completo", () => {
    for (const input of ["@studio.ana", "studio.ana", "instagram.com/studio.ana", "https://www.instagram.com/studio.ana/?hl=pt"]) {
      expect(normalizeInstagram(input)).toBe("https://instagram.com/studio.ana");
    }
    expect(normalizeInstagram("")).toBe("");
    expect(normalizeInstagram("https://meusite.com.br")).toBe("https://meusite.com.br");
    expect(instagramHandle("https://instagram.com/studio.ana")).toBe("@studio.ana");
  });
});
