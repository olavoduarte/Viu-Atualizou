import type { CocaRotationMember, CocaScheduleItem } from "../services/cocaService";

/** Forecast the participant if a visit occurs on this date. Unscheduled days do not advance the queue. */
export function forecastCocaMember(date: string, today: string, order: CocaRotationMember[], currentPosition: number, schedule: CocaScheduleItem[]): CocaRotationMember | null {
  if (date < today || order.length === 0) return null;
  const precedingVisits = schedule.filter((item) => item.scheduledFor >= today && item.scheduledFor < date).length;
  const position = (currentPosition + precedingVisits) % order.length;
  return order.find((member) => member.position === position) ?? null;
}
