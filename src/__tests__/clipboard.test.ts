import { describe, expect, it } from "vitest";

import type { RankedMember } from "../types";
import {
  formatRankingForClipboard,
  formatStatusForClipboard,
} from "../utils/clipboard";
import { localIso, makeMember, makeUpdate } from "./fixtures";

describe("clipboard text formatters", () => {
  it("formats the composite current status for WhatsApp", () => {
    const member = makeMember("olavo", "Olavo Piloto Groto");
    const update = makeUpdate({
      id: "status",
      membroId: member.id,
      tipo: "Aviso",
      descricao: "Aula começou.",
      dataHora: localIso(28, 19, 32),
    });

    expect(
      formatStatusForClipboard(
        {
          update,
          aula: "Eliandro",
          sala: "Lab 32",
          local: "Faculdade",
        },
        member,
      ),
    ).toBe(
      [
        "📢 Viu? Atualizou.",
        "",
        "📚 Aula: Eliandro",
        "🚪 Sala: Lab 32",
        "📍 Faculdade",
        "📝 Aula começou.",
        "",
        "Atualizado por Olavo Piloto Groto às 19:32.",
      ].join("\n"),
    );
  });

  it("formats the empty status explicitly", () => {
    expect(
      formatStatusForClipboard({ update: null, aula: "", sala: "", local: "" }),
    ).toBe("📢 Viu? Atualizou.\n\nNenhuma atualização registrada.");
  });

  it("formats singular and plural warnings in the ranking", () => {
    const olavo: RankedMember = {
      ...makeMember("olavo", "Olavo Piloto Groto"),
      memberId: "olavo",
      totalAtualizacoes: 5,
      totalAdvertencias: 1,
      ultimaAtualizacao: null,
      posicao: 1,
    };
    const enzo: RankedMember = {
      ...makeMember("enzo", "Enzo Movimento"),
      memberId: "enzo",
      totalAtualizacoes: 4,
      totalAdvertencias: 2,
      ultimaAtualizacao: null,
      posicao: 2,
    };

    expect(formatRankingForClipboard([olavo, enzo])).toBe(
      [
        "🏆 PLACAR ATUAL",
        "",
        "Olavo Piloto Groto - 5 ATT / 1 advertência",
        "Enzo Movimento - 4 ATT / 2 advertências",
      ].join("\n"),
    );
  });
});
