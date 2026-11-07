import { describe, expect, it } from "vitest";

import {
  getCurrentSnapshot,
  getMemberStats,
  getRanking,
} from "../utils/selectors";
import { localIso, makeMember, makeUpdate, makeWarning } from "./fixtures";

describe("derived member scores and ranking", () => {
  it("soma a pontuação inicial ao histórico sem criar registros", () => {
    const members = [{ id: "olavo", nome: "Olavo Piloto Groto", foto: null, createdAt: "2026-01-01" }];
    const ranking = getRanking(members, [], []);

    expect(ranking[0]).toMatchObject({
      totalAtualizacoes: 17,
      totalAdvertencias: 4,
    });
  });
  it("orders tied members by fewer warnings and then by name", () => {
    const members = [
      makeMember("zeca", "Zeca"),
      makeMember("bruno", "Bruno"),
      makeMember("alvaro", "Álvaro"),
    ];
    const updates = members.flatMap((member, memberIndex) =>
      [0, 1, 2].map((offset) =>
        makeUpdate({
          id: `${member.id}-${offset}`,
          membroId: member.id,
          dataHora: localIso(20 + memberIndex, 18 + offset),
        }),
      ),
    );
    const warnings = [
      makeWarning({
        id: "warning-alvaro",
        membroId: "alvaro",
        dataHora: localIso(24, 18),
      }),
      makeWarning({
        id: "warning-bruno",
        membroId: "bruno",
        dataHora: localIso(24, 19),
      }),
      makeWarning({
        id: "warning-zeca-1",
        membroId: "zeca",
        dataHora: localIso(24, 20),
      }),
      makeWarning({
        id: "warning-zeca-2",
        membroId: "zeca",
        dataHora: localIso(24, 21),
      }),
    ];

    const ranking = getRanking(members, updates, warnings);

    expect(ranking.map(({ id, posicao }) => ({ id, posicao }))).toEqual([
      { id: "alvaro", posicao: 1 },
      { id: "bruno", posicao: 2 },
      { id: "zeca", posicao: 3 },
    ]);
    expect(ranking.map((member) => member.totalAtualizacoes)).toEqual([3, 3, 3]);
  });

  it("derives counts from records without retaining a stale or negative total", () => {
    const updates = [
      makeUpdate({ id: "u1", membroId: "olavo", dataHora: localIso(27, 18) }),
      makeUpdate({ id: "u2", membroId: "olavo", dataHora: localIso(28, 19) }),
      makeUpdate({ id: "u3", membroId: "enzo", dataHora: localIso(28, 20) }),
    ];
    const warnings = [
      makeWarning({ id: "w1", membroId: "olavo", dataHora: localIso(28, 20) }),
    ];

    expect(getMemberStats("olavo", updates, warnings)).toMatchObject({
      totalAtualizacoes: 2,
      totalAdvertencias: 1,
      ultimaAtualizacao: { id: "u2" },
    });

    const afterRemoval = getMemberStats(
      "olavo",
      updates.filter((update) => update.id !== "u2"),
      [],
    );
    expect(afterRemoval).toMatchObject({
      totalAtualizacoes: 1,
      totalAdvertencias: 0,
      ultimaAtualizacao: { id: "u1" },
    });
    expect(getMemberStats("sem-registros", [], [])).toMatchObject({
      totalAtualizacoes: 0,
      totalAdvertencias: 0,
      ultimaAtualizacao: null,
    });
  });
});

describe("composite current status", () => {
  it("uses the current update while retaining the latest populated value per field", () => {
    const updates = [
      makeUpdate({
        id: "aula",
        membroId: "olavo",
        tipo: "Aula",
        aula: "Eliandro",
        sala: "Sala 15",
        local: "Faculdade",
        dataHora: localIso(28, 18),
      }),
      makeUpdate({
        id: "sala",
        membroId: "enzo",
        tipo: "Sala",
        sala: "Lab 32",
        dataHora: localIso(28, 19),
      }),
      makeUpdate({
        id: "local",
        membroId: "alvaro",
        tipo: "Lanchonete",
        local: "Lanchonete",
        descricao: "Todo mundo comendo.",
        // A newly saved, backdated update must still become the current one.
        dataHora: localIso(28, 17, 30),
        createdAt: localIso(28, 20),
      }),
    ];

    expect(getCurrentSnapshot(updates)).toEqual({
      update: updates[2],
      aula: "Eliandro",
      sala: "Lab 32",
      local: "Lanchonete",
    });
  });

  it("returns a neutral snapshot when there are no updates", () => {
    expect(getCurrentSnapshot([])).toEqual({
      update: null,
      aula: "",
      sala: "",
      local: "",
    });
  });
});
