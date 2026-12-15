const timeZone = "Europe/Belgrade";
const dateTimePartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partsOf(date: Date) {
  return Object.fromEntries(dateTimePartsFormatter.formatToParts(date)
    .filter(({ type }) => type !== "literal")
    .map(({ type, value }) => [type, Number(value)]));
}

export function belgradeDateTimeToUtc(dateValue: string, timeValue: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !/^\d{2}:\d{2}$/.test(timeValue)) {
    return null;
  }

  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour, minute] = timeValue.split(":").map(Number);
  const parsedDate = new Date(`${dateValue}T00:00:00.000Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dateValue ||
      hour > 23 || minute > 59) {
    return null;
  }

  const targetWallTime = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = targetWallTime;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = partsOf(new Date(candidate));
    const representedWallTime = Date.UTC(
      parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second,
    );
    candidate += targetWallTime - representedWallTime;
  }

  const result = new Date(candidate);
  const finalParts = partsOf(result);
  return finalParts.year === year && finalParts.month === month && finalParts.day === day &&
    finalParts.hour === hour && finalParts.minute === minute
    ? result
    : null;
}

export function belgradeDateTimeInputValues(date: Date) {
  const parts = partsOf(date);
  return {
    date: `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`,
    time: `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
  };
}
