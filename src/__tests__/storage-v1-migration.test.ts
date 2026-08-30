import { describe, expect, it } from "vitest";

import { normalizeAppState } from "../data/storage";

describe("localStorage v1 migration", () => {
  it("enriches required members with initial emails without losing records", () => {
    const normalized = normalizeAppState(
      {
        version: 1,
        data: {
          members: [
            {
              id: "olavo-piloto-groto",
              nome: "Olavo Piloto Groto",
              foto: "data:image/jpeg;base64,legacy-photo",
              createdAt: "2026-08-28T12:00:00.000Z",
            },
            {
              id: "enzo-movimento",
              nome: "Enzo Movimento",
              foto: null,
              createdAt: "2026-08-28T12:00:00.000Z",
            },
            {
              id: "julliano-autosom",
              nome: "Julliano AutoSom",
              foto: null,
              createdAt: "2026-08-28T12:00:00.000Z",
            },
            {
              id: "vinicim-minoria",
              nome: "Vinicim Minoria",
              foto: null,
              createdAt: "2026-08-28T12:00:00.000Z",
            },
          ],
          updates: [
            {
              id: "update_legacy_1",
              membroId: "olavo-piloto-groto",
              tipo: "Aula",
              aula: "Eliandro",
              sala: "Lab 32",
              local: "Faculdade",
              descricao: "Professor chegou.",
              dataHora: "2026-08-29T22:45:00.000Z",
              createdAt: "2026-08-29T22:45:01.000Z",
            },
          ],
          warnings: [
            {
              id: "warning_legacy_1",
              membroId: "enzo-movimento",
              aplicadoPor: "olavo-piloto-groto",
              motivo: "Não avisou a mudança de sala.",
              dataHora: "2026-08-29T23:12:00.000Z",
              createdAt: "2026-08-29T23:12:01.000Z",
            },
          ],
        },
      },
      new Date("2026-08-30T12:00:00.000Z"),
    );

    expect(normalized.members).toHaveLength(4);
    expect(
      Object.fromEntries(
        normalized.members.map((member) => [member.id, member.email]),
      ),
    ).toEqual({
      "olavo-piloto-groto": "olavo@viuliberou.com.br",
      "enzo-movimento": "enzo@viuliberou.com.br",
      "julliano-autosom": "julliano@viuliberou.com.br",
      "vinicim-minoria": "vinicim@viuliberou.com.br",
    });
    expect(normalized.members[0]).toMatchObject({
      id: "olavo-piloto-groto",
      foto: "data:image/jpeg;base64,legacy-photo",
      facialRegistered: false,
      facialRegisteredAt: null,
    });

    expect(normalized.updates).toEqual([
      expect.objectContaining({
        id: "update_legacy_1",
        membroId: "olavo-piloto-groto",
        tipo: "Aula",
        aula: "Eliandro",
        sala: "Lab 32",
        descricao: "Professor chegou.",
      }),
    ]);
    expect(normalized.warnings).toEqual([
      expect.objectContaining({
        id: "warning_legacy_1",
        membroId: "enzo-movimento",
        aplicadoPor: "olavo-piloto-groto",
        motivo: "Não avisou a mudança de sala.",
      }),
    ]);
  });
});
