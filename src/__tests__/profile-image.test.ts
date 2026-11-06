import { describe, expect, it } from "vitest";
import { validateProfilePhoto } from "../utils/image";

describe("validação de foto de perfil", () => {
  it("aceita JPEG, PNG e WebP dentro do limite", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(() => validateProfilePhoto(new File(["foto"], "foto", { type }))).not.toThrow();
    }
  });
  it("recusa formato desconhecido e arquivo acima de 10 MB", () => {
    expect(() => validateProfilePhoto(new File(["x"], "foto.svg", { type: "image/svg+xml" }))).toThrow();
    expect(() => validateProfilePhoto(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.jpg", { type: "image/jpeg" }))).toThrow();
  });
});
