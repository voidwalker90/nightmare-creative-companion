export function prefers24HourClock(locale?: string) {
  const hourCycle = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions()
    .hourCycle;
  return hourCycle === "h23" || hourCycle === "h24";
}

export function formatDeviceTime(date: Date, use24Hour: boolean) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: use24Hour ? "h23" : "h12",
  }).format(date);
}

export function formatDeviceDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function batteryPercentage(level: number) {
  if (!Number.isFinite(level) || level < 0 || level > 1) return null;
  return Math.round(level * 100);
}

export function batteryIconVariant(percentage: number) {
  if (percentage <= 20) return "low";
  if (percentage >= 85) return "full";
  return "normal";
}
