import { describe, expect, it } from "vitest";

import {
  addWarningRequest,
  cocaParticipantRequest,
  cocaPaymentRequest,
  cocaReorderRequest,
  cocaSetCurrentRequest,
  cocaScheduleCreateRequest,
  cocaScheduleDeleteRequest,
  createUpdateRequest,
  deleteUpdateRequest,
  deleteWarningRequest,
  updateMemberPhotoRequest,
  updateUpdateRequest,
} from "../services/operationService";
import type { UpdateDraft, WarningDraft } from "../types";

describe("verified operation request builders", () => {
  it("builds CREATE_UPDATE from domain fields and ignores a forged actor/member", () => {
    const draft = {
      tipo: "Aula",
      aula: "  Eliandro  ",
      sala: "  Lab 32 ",
      local: " Faculdade ",
      descricao: " Professor chegou. ",
      dataHora: "2026-08-29T19:45:00-03:00",
      membroId: "enzo-movimento",
      aplicadoPor: "enzo-movimento",
      actorId: "enzo-movimento",
    } as UpdateDraft & {
      membroId: string;
      aplicadoPor: string;
      actorId: string;
    };

    const request = createUpdateRequest(draft);

    expect(request).toEqual({
      action: "CREATE_UPDATE",
      payload: {
        tipo: "Aula",
        aula: "Eliandro",
        sala: "Lab 32",
        local: "Faculdade",
        descricao: "Professor chegou.",
        dataHora: "2026-08-29T22:45:00.000Z",
      },
    });
    expect(request.payload).not.toHaveProperty("membroId");
    expect(request.payload).not.toHaveProperty("aplicadoPor");
    expect(request.payload).not.toHaveProperty("actorId");
  });

  it("builds UPDATE_UPDATE with the entity id but never a replacement author", () => {
    const draft = {
      tipo: "Sala",
      sala: " Sala 15 ",
      dataHora: "2026-08-30T09:10:00Z",
      membroId: "vinicim-minoria",
      actor: "vinicim-minoria",
    } as UpdateDraft & { membroId: string; actor: string };

    const request = updateUpdateRequest("update_183", draft);

    expect(request).toEqual({
      action: "UPDATE_UPDATE",
      payload: {
        id: "update_183",
        tipo: "Sala",
        aula: "",
        sala: "Sala 15",
        local: "",
        descricao: "",
        dataHora: "2026-08-30T09:10:00.000Z",
      },
    });
    expect(request.payload).not.toHaveProperty("membroId");
    expect(request.payload).not.toHaveProperty("actor");
    expect(request.payload).not.toHaveProperty("aplicadoPor");
  });

  it("builds ADD_WARNING with only its target, reason and normalized date", () => {
    const draft = {
      membroId: "enzo-movimento",
      motivo: "  Não avisou a mudança de sala.  ",
      dataHora: "2026-08-29T20:12:00-03:00",
      aplicadoPor: "julliano-autosom",
      actorId: "julliano-autosom",
    } as WarningDraft & { aplicadoPor: string; actorId: string };

    const request = addWarningRequest(draft);

    expect(request).toEqual({
      action: "ADD_WARNING",
      payload: {
        membroId: "enzo-movimento",
        motivo: "Não avisou a mudança de sala.",
        dataHora: "2026-08-29T23:12:00.000Z",
      },
    });
    expect(request.payload).not.toHaveProperty("aplicadoPor");
    expect(request.payload).not.toHaveProperty("actorId");
  });

  it("rejects empty warning reasons and invalid operation dates", () => {
    expect(() =>
      addWarningRequest({
        membroId: "enzo-movimento",
        motivo: "   ",
        dataHora: "2026-08-29T20:12:00Z",
      }),
    ).toThrow("Informe o motivo da advertência.");

    expect(() =>
      createUpdateRequest({
        tipo: "Aula",
        dataHora: "data-inválida",
      }),
    ).toThrow("A data e o horário informados são inválidos.");
  });

  it("builds exact delete and member-photo payloads", () => {
    expect(deleteUpdateRequest("update_183")).toEqual({
      action: "DELETE_UPDATE",
      payload: { id: "update_183" },
    });
    expect(deleteWarningRequest("warning_82")).toEqual({
      action: "DELETE_WARNING",
      payload: { id: "warning_82" },
    });
    expect(updateMemberPhotoRequest("https://cdn.example/foto.jpg")).toEqual({
      action: "UPDATE_MEMBER_PHOTO",
      payload: { foto: "https://cdn.example/foto.jpg" },
    });
    expect(updateMemberPhotoRequest(null)).toEqual({
      action: "UPDATE_MEMBER_PHOTO",
      payload: { foto: null },
    });
  });

  it("builds Coca da Vez requests without trusting a client-side actor", () => {
    expect(cocaPaymentRequest("member-1", "2026-11-04T19:00:00-03:00", "  Sem observação  ")).toEqual({
      action: "COCA_REGISTER_PAYMENT",
      payload: {
        memberId: "member-1",
        paidAt: "2026-11-04T22:00:00.000Z",
        note: "Sem observação",
        allowOutOfTurn: false,
      },
    });
    expect(cocaReorderRequest(["member-2", "member-1"])).toEqual({
      action: "COCA_REORDER",
      payload: { orderedMemberIds: ["member-2", "member-1"] },
    });
    expect(cocaSetCurrentRequest("member-3", ["member-1", "member-2", "member-3"])).toEqual({
      action: "COCA_REORDER",
      payload: { orderedMemberIds: ["member-3", "member-1", "member-2"] },
    });
    expect(cocaParticipantRequest("COCA_ADD_PARTICIPANT", "member-3")).toEqual({
      action: "COCA_ADD_PARTICIPANT",
      payload: { memberId: "member-3" },
    });
    expect(cocaParticipantRequest("COCA_REMOVE_PARTICIPANT", "member-3")).toEqual({
      action: "COCA_REMOVE_PARTICIPANT",
      payload: { memberId: "member-3" },
    });
    expect(cocaScheduleCreateRequest("2026-11-11", "Visita da turma")).toEqual({
      action: "COCA_SCHEDULE_CREATE",
      payload: { scheduledFor: "2026-11-11", note: "Visita da turma" },
    });
    expect(cocaScheduleCreateRequest(["2026-11-11", "2026-11-18"], "Duas visitas")).toEqual({
      action: "COCA_SCHEDULE_CREATE",
      payload: { scheduledFor: ["2026-11-11", "2026-11-18"], note: "Duas visitas" },
    });
    expect(cocaScheduleDeleteRequest("schedule-1")).toEqual({
      action: "COCA_SCHEDULE_DELETE",
      payload: { id: "schedule-1" },
    });
  });
});
