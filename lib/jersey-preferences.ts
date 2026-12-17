export const jerseyNumberFields = ["Jersey Choice 1", "Jersey Choice 2", "Jersey Choice 3"] as const;
export const jerseySizes = {
  YXS: "Youth XS",
  YS: "Youth Small",
  YM: "Youth Medium",
  YL: "Youth Large",
  YXL: "Youth XL",
  AS: "Adult Small",
  AM: "Adult Medium",
  AL: "Adult Large",
  AXL: "Adult XL",
  A2XL: "Adult 2XL",
  A3XL: "Adult 3XL",
  A4XL: "Adult 4XL",
} as const;

export function readJerseyPreferences(form: FormData) {
  const values = jerseyNumberFields.map((field) => String(form.get(field) ?? "").trim());
  const size = String(form.get("Jersey Size") ?? "").trim();
  const choices = values.map(Number);
  if (values.some((value) => !/^\d{1,2}$/.test(value)) ||
      new Set(choices).size !== 3 || !Object.hasOwn(jerseySizes, size)) {
    return null;
  }
  return { choices, jersey_size: size };
}
