// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { processMomentPhoto } from "../utils/momentPhoto";

describe("fotografia de momento", () => {
  afterEach(() => vi.restoreAllMocks());

  it("rejeita arquivo que declara imagem mas contém outro formato", async () => {
    const file = new File(["conteúdo inválido"], "imagem.jpg", { type: "image/jpeg" });
    Object.defineProperty(file, "slice", { value: () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }) });
    await expect(processMomentPhoto(file)).rejects.toThrow("Formato não suportado");
  });

  it("recusa arquivos acima do limite antes de decodificar", async () => {
    const file = new File([new Uint8Array(15 * 1024 * 1024 + 1)], "grande.png", { type: "image/png" });
    await expect(processMomentPhoto(file)).rejects.toThrow("até 15 MB");
  });
});
