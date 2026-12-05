// Use labelled lines so assessment answers, care plans and exports can share the
// existing text field. Unstructured text from older forms stays verbatim in notes.
export const medicationLabels = {
  name: "Medication",
  dose: "Dose",
  frequency: "Frequency",
  route: "Route",
  changes: "Changes",
} as const;

export type MedicationEntry = Record<keyof typeof medicationLabels, string>;
export const medicationKeys = Object.keys(
  medicationLabels,
) as (keyof MedicationEntry)[];

export function readMedicationList(text: string) {
  const entries: MedicationEntry[] = [];
  const lines = text.split("\n");
  let offset = 0;
  while (
    medicationKeys.every((key, i) =>
      lines[offset + i]?.startsWith(medicationLabels[key] + ":"),
    )
  ) {
    const entry = {} as MedicationEntry;
    for (const key of medicationKeys) {
      entry[key] = lines[offset++]
        .slice(medicationLabels[key].length + 1)
        .replace(/^ /, "");
    }
    entries.push(entry);
  }
  return { entries, notes: lines.slice(offset).join("\n") };
}

export function writeMedicationList(entries: MedicationEntry[], notes: string) {
  const blocks = entries
    .filter((entry) => medicationKeys.some((key) => entry[key].trim()))
    .map((entry) =>
      medicationKeys
        .map(
          (key) =>
            medicationLabels[key] + (entry[key] ? ": " + entry[key] : ":"),
        )
        .join("\n"),
    );
  if (notes) blocks.push(notes);
  return blocks.join("\n");
}

export function formatMedicationList(text: string) {
  const { entries, notes } = readMedicationList(text);
  const lines = entries.map((entry) =>
    medicationKeys
      .filter((key) => entry[key])
      .map((key) =>
        key === "name" ? entry.name : medicationLabels[key] + ": " + entry[key],
      )
      .join(" · "),
  );
  if (notes) lines.push(notes);
  return lines.join("\n");
}
