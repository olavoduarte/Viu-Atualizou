import { beforeEach, describe, expect, it, vi } from "vitest";
import { publishUpdate } from "../services/publishUpdateService";

const stage = vi.fn();
const discard = vi.fn();
vi.mock("../services/momentPhotoService", () => ({
  stageMomentPhoto: (...args: unknown[]) => stage(...args),
  discardMomentPhoto: (...args: unknown[]) => discard(...args),
}));

const values = {
  tipo: "Aviso" as const,
  aula: "",
  sala: "",
  local: "",
  descricao: "Momento",
  dataHora: "2026-11-09T10:00:00.000Z",
  photo: { image: new Blob(["image"]), thumbnail: new Blob(["thumb"]) },
};
const proof = { token: "proof", expiresAt: "2099-01-01T00:00:00.000Z" };

describe("publicação com foto preparada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stage.mockResolvedValue("7b17ef47-60b5-4a33-8db4-ae6748a82348");
    discard.mockResolvedValue(undefined);
  });

  it("inclui o ID da foto na requisição validada e usada na operação", async () => {
    const verify = vi.fn().mockResolvedValue(proof);
    const execute = vi.fn().mockResolvedValue(undefined);
    await publishUpdate(values, verify, execute);
    const request = verify.mock.calls[0][0];
    expect(request.payload.photoId).toBe("7b17ef47-60b5-4a33-8db4-ae6748a82348");
    expect(execute).toHaveBeenCalledWith(request, proof);
    expect(discard).not.toHaveBeenCalled();
  });

  it("descarta a foto se a confirmação facial for cancelada", async () => {
    const verify = vi.fn().mockRejectedValue(new Error("cancelada"));
    const execute = vi.fn();
    await expect(publishUpdate(values, verify, execute)).rejects.toThrow("cancelada");
    expect(discard).toHaveBeenCalledWith("7b17ef47-60b5-4a33-8db4-ae6748a82348");
    expect(execute).not.toHaveBeenCalled();
  });

  it("descarta a foto se a operação validada falhar", async () => {
    const verify = vi.fn().mockResolvedValue(proof);
    const execute = vi.fn().mockRejectedValue(new Error("falha no backend"));
    await expect(publishUpdate(values, verify, execute)).rejects.toThrow("falha no backend");
    expect(discard).toHaveBeenCalledTimes(1);
  });
});
