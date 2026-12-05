/** @jest-environment node */
import { clientDiagnosisData } from "@/lib/client-primary-diagnosis";
import { searchIcd10 } from "@/lib/icd10-lookup";

jest.mock("@/lib/icd10-lookup", () => ({ searchIcd10: jest.fn() }));
const lookup = jest.mocked(searchIcd10);
beforeEach(() => lookup.mockReset());

test("keeps the selected code and its condition together without a second lookup", async () => {
  expect(await clientDiagnosisData({ primaryDiagnosis: "I10", primaryDiagnosisDescription: "Selected condition" }))
    .toEqual({ primaryDiagnosis: "I10", primaryDiagnosisDescription: "Selected condition", diagnosisCodes: ["I10"] });
  expect(lookup).not.toHaveBeenCalled();
});

test("looks up the exact code when onboarding is submitted before suggestions arrive", async () => {
  lookup.mockResolvedValue({ total: 2, results: [
    { code: "E11.90", description: "Different match" }, { code: "E11.9", description: "Exact match" },
  ] });
  expect(await clientDiagnosisData({ primaryDiagnosis: " e11.9 " })).toEqual({
    primaryDiagnosis: "E11.9", primaryDiagnosisDescription: "Exact match", diagnosisCodes: ["E11.9"],
  });
});

test("preserves an unverified entry when no exact diagnosis is available", async () => {
  lookup.mockResolvedValue({ total: 1, results: [{ code: "E11.9", description: "Different match" }] });
  expect(await clientDiagnosisData({ primaryDiagnosis: "E11" })).toEqual({
    primaryDiagnosis: "E11", primaryDiagnosisDescription: null, diagnosisCodes: [],
  });
  lookup.mockRejectedValue(new Error("Unavailable"));
  expect(await clientDiagnosisData({ primaryDiagnosis: "I10" })).toEqual({
    primaryDiagnosis: "I10", primaryDiagnosisDescription: null, diagnosisCodes: [],
  });
});

test("accepts legacy free text and optional blank diagnoses", async () => {
  expect(await clientDiagnosisData({ primaryDiagnosis: "Prior narrative" })).toEqual({
    primaryDiagnosis: "Prior narrative", primaryDiagnosisDescription: null, diagnosisCodes: [],
  });
  expect(await clientDiagnosisData({})).toEqual({ primaryDiagnosis: null, primaryDiagnosisDescription: null, diagnosisCodes: [] });
  expect(lookup).not.toHaveBeenCalled();
});
