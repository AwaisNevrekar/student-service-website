import "server-only";
import { formatMinute } from "@/lib/logic";

export interface ZoneGroup {
  region: string;
  zones: { id: string; name: string }[];
}

const HOUR = 3_600_000;
let built: { hour: number; groups: ZoneGroup[] } | undefined;

/** "UTC+04:00", as it is now. */
function offset(id: string, now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: id, timeZoneName: "longOffset" }).formatToParts(now);
  const text = parts.find(({ type }) => type === "timeZoneName")?.value.replace("GMT", "UTC") ?? "UTC";
  return text === "UTC" ? `UTC+${formatMinute(0)}` : text;
}

/** "America/Argentina/Buenos_Aires" gives "Argentina, Buenos Aires (UTC-03:00)" under "America". */
function entry(id: string, now: Date) {
  const [region = "", ...rest] = id.replaceAll("_", " ").split("/");
  return rest.length > 0
    ? { region, zone: { id, name: `${rest.join(", ")} (${offset(id, now)})` } }
    : { region: "Other", zone: { id, name: id === "UTC" ? id : `${id} (${offset(id, now)})` } };
}

/**
 * Every zone this server knows, by region. Built here and not in the browser, because the two can spell a zone
 * differently, and the saved one would then be missing from its own list. `saved` is added when it is not on it.
 */
export function zoneGroups(saved: string): ZoneGroup[] {
  const now = new Date();
  const hour = Math.floor(now.getTime() / HOUR);
  const group = (ids: string[]): ZoneGroup[] => {
    const regions = new Map<string, ZoneGroup>();
    for (const { region, zone } of ids.map((id) => entry(id, now))) {
      const found = regions.get(region) ?? { region, zones: [] };
      found.zones.push(zone);
      regions.set(region, found);
    }
    return [...regions.values()];
  };
  // The offsets change with the clocks, so the list is made again every hour.
  if (built?.hour !== hour) built = { hour, groups: group([...Intl.supportedValuesOf("timeZone"), "UTC"]) };
  const { groups } = built;
  return groups.some(({ zones }) => zones.some(({ id }) => id === saved)) ? groups : [...groups, ...group([saved])];
}
