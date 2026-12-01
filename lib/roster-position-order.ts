type RosterPlayer = {
  primary_position: string | null;
  secondary_position: string | null;
  athlete_first_name: string;
  athlete_last_name: string;
};

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function comparePosition(a: string | null, b: string | null) {
  const first = a?.trim() || "";
  const second = b?.trim() || "";
  return Number(!first) - Number(!second) || collator.compare(first, second);
}

export function compareRosterPositions(a: RosterPlayer | null, b: RosterPlayer | null) {
  if (!a || !b) return Number(!a) - Number(!b);
  return comparePosition(a.primary_position, b.primary_position)
    || comparePosition(a.secondary_position, b.secondary_position)
    || collator.compare(a.athlete_last_name, b.athlete_last_name)
    || collator.compare(a.athlete_first_name, b.athlete_first_name);
}

export function rosterPositions(player: RosterPlayer | null) {
  return [player?.primary_position?.trim(), player?.secondary_position?.trim()]
    .filter((value): value is string => Boolean(value));
}
