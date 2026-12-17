export type ICalendarEvent = {
  id: string;
  activity: string;
  activityDescription: string | null;
  employee: string;
  department: string;
  startsAt: Date;
  endsAt: Date;
};

function escapeText(value: string) {
  return value
    .replace(/\r\n|\r|\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldLine(line: string) {
  const folded: string[] = [];
  let current = "";
  let octets = 0;

  for (const character of line) {
    const characterOctets = Buffer.byteLength(character, "utf8");
    if (octets + characterOctets > 75) {
      folded.push(current);
      current = ` ${character}`;
      octets = 1 + characterOctets;
    } else {
      current += character;
      octets += characterOctets;
    }
  }

  folded.push(current);
  return folded.join("\r\n");
}

function toUtcDateTime(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildICalendar(events: ICalendarEvent[], generatedAt = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//FON ITEH//Evidencija prisustva//SR",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText("Evidencija prisustva")}`,
    "X-WR-TIMEZONE:Europe/Belgrade",
  ];

  const stamp = toUtcDateTime(generatedAt);
  for (const event of events) {
    const description = [
      `Zaposleni: ${event.employee}`,
      `Odeljenje: ${event.department}`,
      event.activityDescription,
    ].filter(Boolean).join("\n");

    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@iteh-evidencija-prisustva.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toUtcDateTime(event.startsAt)}`,
      `DTEND:${toUtcDateTime(event.endsAt)}`,
      `SUMMARY:${escapeText(event.activity)}`,
      `DESCRIPTION:${escapeText(description)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
