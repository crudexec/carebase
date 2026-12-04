import { z } from "zod";

export const diagnosisSelectionSchema = z.object({
  code: z.string().trim().min(1),
  description: z.string().trim().min(1),
  type: z.enum(["PRIMARY", "SECONDARY", "ADMITTING", "PRINCIPAL"]).optional(),
});

export function readDiagnosisSelections(value: unknown) {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    const result = diagnosisSelectionSchema.safeParse(entry);
    return result.success ? [result.data] : [];
  });
}

export function diagnosisRole(options: unknown) {
  if (options && typeof options === "object" && "diagnosisRole" in options) {
    const role = options.diagnosisRole;
    if (role === "PRIMARY" || role === "SECONDARY") return role;
  }
  return undefined;
}
