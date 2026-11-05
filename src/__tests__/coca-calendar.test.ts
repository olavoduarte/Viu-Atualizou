import { describe, expect, it } from "vitest";
import { forecastCocaMember } from "../utils/cocaCalendar";
import type { CocaRotationMember, CocaScheduleItem } from "../services/cocaService";

const order: CocaRotationMember[] = ["A", "B", "C"].map((name, position) => ({ memberId: name, name, position, photo: null, isCurrent: position === 1 }));
const visit = (scheduledFor: string): CocaScheduleItem => ({ id: scheduledFor, scheduledFor, note: "", memberId: null, memberName: null, memberPhoto: null, past: false });

describe("previsão do rodízio", () => {
  it("ignora visitas passadas e dias sem visita e avança circularmente", () => {
    const visits = [visit("2026-10-31"), visit("2026-11-04"), visit("2026-11-10"), visit("2026-11-17")];
    expect(forecastCocaMember("2026-11-04", "2026-11-04", order, 1, visits)?.name).toBe("B");
    expect(forecastCocaMember("2026-11-09", "2026-11-04", order, 1, visits)?.name).toBe("C");
    expect(forecastCocaMember("2026-11-10", "2026-11-04", order, 1, visits)?.name).toBe("C");
    expect(forecastCocaMember("2026-11-18", "2026-11-04", order, 1, visits)?.name).toBe("B");
    expect(forecastCocaMember("2026-11-03", "2026-11-04", order, 1, visits)).toBeNull();
  });
});
