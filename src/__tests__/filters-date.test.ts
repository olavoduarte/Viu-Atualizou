import { describe, expect, it } from "vitest";

import {
  localDateTimeToIso,
  toDateTimeLocalValue,
  toLocalDateKey,
  toLocalMonthKey,
} from "../utils/date";
import { filterUpdates } from "../utils/selectors";
import { localIso, makeMember, makeUpdate } from "./fixtures";

describe("local date helpers", () => {
  it("round-trips a datetime-local value without shifting the calendar date", () => {
    const localDate = new Date(2026, 7, 28, 19, 32);

    expect(toLocalDateKey(localDate)).toBe("2026-08-28");
    expect(toLocalMonthKey(localDate)).toBe("2026-08");
    expect(toDateTimeLocalValue(localDate)).toBe("2026-08-28T19:32");
    expect(localDateTimeToIso("2026-08-28T19:32")).toBe(
      localDate.toISOString(),
    );
  });

  it("returns empty values for invalid dates", () => {
    expect(toLocalDateKey("data-inválida")).toBe("");
    expect(toLocalMonthKey("data-inválida")).toBe("");
    expect(toDateTimeLocalValue("data-inválida")).toBe("");
    expect(localDateTimeToIso("data-inválida")).toBeNull();
  });
});

describe("update filters", () => {
  const members = [
    makeMember("olavo", "Olavo Piloto Groto"),
    makeMember("enzo", "Enzo Movimento"),
  ];
  const updates = [
    makeUpdate({
      id: "aula-28",
      membroId: "olavo",
      tipo: "Aula",
      aula: "Introdução à Computação",
      sala: "Lab 32",
      local: "Faculdade",
      descricao: "Professor chegou.",
      dataHora: localIso(28, 19, 32),
    }),
    makeUpdate({
      id: "intervalo-27",
      membroId: "enzo",
      tipo: "Intervalo",
      local: "Cantina",
      descricao: "Café no intervalo.",
      dataHora: localIso(27, 18, 55),
    }),
    makeUpdate({
      id: "sala-29",
      membroId: "olavo",
      tipo: "Sala",
      sala: "Sala 15",
      descricao: "Mudança de sala.",
      dataHora: localIso(29, 18),
    }),
  ];

  it("combines member, type, local date, professor and search filters", () => {
    const result = filterUpdates(
      updates,
      {
        membroId: "olavo",
        tipo: "Aula",
        data: "2026-08-28",
        aula: "introducao a computacao",
        busca: "PROFESSOR",
      },
      members,
    );

    expect(result.map((update) => update.id)).toEqual(["aula-28"]);
  });

  it("uses accent-insensitive search across member and update fields", () => {
    expect(filterUpdates(updates, { busca: "cafe" }, members)).toHaveLength(1);
    expect(filterUpdates(updates, { busca: "olavo piloto" }, members)).toHaveLength(
      2,
    );
  });

  it("treats date range boundaries as inclusive and sorts newest first", () => {
    const result = filterUpdates(
      updates,
      { de: "2026-08-27", ate: "2026-08-28" },
      members,
    );

    expect(result.map((update) => update.id)).toEqual([
      "aula-28",
      "intervalo-27",
    ]);
  });
});
