import { describe, expect, it } from "vitest";

import { friendlyFacialMessage } from "../services/facialService";

describe("friendly facial validation messages", () => {
  it("explains when no face is visible", () => {
    expect(friendlyFacialMessage("NO_FACE")).toBe(
      "Não conseguimos encontrar um rosto. Posicione-se melhor e tente novamente.",
    );
  });

  it("blocks captures containing multiple faces", () => {
    expect(friendlyFacialMessage("MULTIPLE_FACES")).toBe(
      "Detectamos mais de uma pessoa na câmera. Certifique-se de que apenas você esteja visível.",
    );
  });

  it("makes a session-to-face mismatch explicit", () => {
    expect(friendlyFacialMessage("FACE_MISMATCH")).toBe(
      "A facial identificada não corresponde ao usuário conectado.",
    );
  });

  it("fails closed when the provider is unavailable", () => {
    expect(friendlyFacialMessage("PROVIDER_UNAVAILABLE")).toBe(
      "O serviço facial está indisponível. Nenhuma alteração foi realizada.",
    );
  });
});
