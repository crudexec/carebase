import { searchIcd10 } from "./icd10-lookup";
import { z } from "zod";

export const clientDiagnosisFields = {
  primaryDiagnosis: z.string().optional(),
  primaryDiagnosisDescription: z.string().optional(),
};

export async function clientDiagnosisData(input: {
  primaryDiagnosis?: string;
  primaryDiagnosisDescription?: string;
}) {
  const diagnosis = input.primaryDiagnosis?.trim();
  // Older versions accepted a narrative in this field. Only put codes in the code list.
  const code = diagnosis && /^[A-Z][0-9][A-Z0-9](?:\.[A-Z0-9]{1,4})?$/i.test(diagnosis)
    ? diagnosis.toUpperCase() : undefined;
  let description = code ? input.primaryDiagnosisDescription?.trim() : undefined;
  // The user can advance past Care Needs before the debounced lookup finishes.
  if (code && !description) {
    try {
      const { results } = await searchIcd10(code, 15);
      description = results.find(result => result.code === code)?.description;
    } catch {
      // Preserve the entered diagnosis if the catalog is temporarily unavailable.
    }
  }
  return {
    primaryDiagnosis: code || diagnosis || null,
    primaryDiagnosisDescription: description || null,
    diagnosisCodes: code && description ? [code] : [],
  };
}
