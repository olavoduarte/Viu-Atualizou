export type DateInput = string | number | Date;

export function toValidDate(value: DateInput): Date | null {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function toLocalDateKey(value: DateInput): string {
  const date = toValidDate(value);
  if (!date) {
    return "";
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toLocalMonthKey(value: DateInput): string {
  const date = toValidDate(value);
  if (!date) {
    return "";
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function toDateTimeLocalValue(value: DateInput): string {
  const date = toValidDate(value);
  if (!date) {
    return "";
  }
  return `${toLocalDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localDateTimeToIso(value: string): string | null {
  const date = toValidDate(value);
  return date ? date.toISOString() : null;
}

export function formatDate(value: DateInput): string {
  const date = toValidDate(value);
  return date
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date)
    : "-";
}

export function formatTime(value: DateInput): string {
  const date = toValidDate(value);
  return date
    ? new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date)
    : "-";
}

export function formatDateTime(value: DateInput): string {
  const date = toValidDate(value);
  return date
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date)
    : "-";
}

export function formatMonthLabel(value: DateInput): string {
  const date = toValidDate(value);
  if (!date) {
    return "-";
  }
  const label = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(date);
  return label.charAt(0).toLocaleUpperCase("pt-BR") + label.slice(1);
}

export function formatRelativeTime(
  value: DateInput,
  now: DateInput = new Date(),
): string {
  const date = toValidDate(value);
  const reference = toValidDate(now);
  if (!date || !reference) {
    return "-";
  }

  const difference = date.getTime() - reference.getTime();
  const absolute = Math.abs(difference);
  if (absolute < 45_000) {
    return "agora";
  }

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;
  const year = 365 * day;
  let divisor: number;
  let unit: Intl.RelativeTimeFormatUnit;

  if (absolute < 45 * minute) {
    divisor = minute;
    unit = "minute";
  } else if (absolute < 22 * hour) {
    divisor = hour;
    unit = "hour";
  } else if (absolute < 26 * day) {
    divisor = day;
    unit = "day";
  } else if (absolute < 320 * day) {
    divisor = month;
    unit = "month";
  } else {
    divisor = year;
    unit = "year";
  }

  const amount = Math.round(difference / divisor) || (difference < 0 ? -1 : 1);
  return new Intl.RelativeTimeFormat("pt-BR", { numeric: "always" }).format(
    amount,
    unit,
  );
}
