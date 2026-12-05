import { isSkilledNursingAssessment } from "./assessment-sources";

export function carePlanSource(template: Parameters<typeof isSkilledNursingAssessment>[0]) {
  if (isSkilledNursingAssessment(template)) return "nursing";
  if (template.id === "carebase-care-planning-v1") return "standard";
  return "other";
}

export type CarePlanSource = ReturnType<typeof carePlanSource>;

const standardFields = {
  CPA_MEDICATIONS: "medications",
  CPA_ALLERGIES: "allergies",
  CPA_NUTRITION: "nutritionalRequirements",
  CPA_FUNCTION: "otherFunctionalLimit",
  CPA_COGNITION: "cognitiveStatus",
  CPA_EQUIPMENT: "dmeSupplies",
  CPA_SAFETY: "safetyMeasures",
  CPA_CAREGIVER: "caregiverNeeds",
  CPA_PREFERENCES: "carePreferences",
  CPA_INTERVENTIONS: "cert485Orders",
  CPA_FREQUENCY: "cert485Orders",
  CPA_GOALS: "cert485Goals",
  CPA_DISCHARGE: "cert485Goals",
} as const;

const nursingFields = {
  NURSING_INTERVENTIONS: "cert485Orders",
  NURSING_VISIT_FREQUENCY: "cert485Orders",
  NURSING_TREATMENT_DETAILS: "cert485Orders",
  NURSING_GOALS: "cert485Goals",
  NURSING_REHAB_POTENTIAL: "cert485Goals",
  NURSING_DISCHARGE: "cert485Goals",
  NURSING_LOC: "cognitiveStatus",
  NURSING_ORIENTATION: "cognitiveStatus",
  NURSING_MOTOR_STRENGTH: "otherFunctionalLimit",
  NURSING_ADL: "otherFunctionalLimit",
  NURSING_OTHER_ACTIVITIES: "otherActivitiesPermit",
  NURSING_MEDICATIONS: "medications",
  NURSING_ALLERGIES: "allergies",
  NURSING_DME: "dmeSupplies",
  NURSING_SAFETY: "safetyMeasures",
  NURSING_NUTRITION: "nutritionalRequirements",
  NURSING_CAREGIVER: "caregiverNeeds",
  NURSING_PREFERENCES: "carePreferences",
} as const;

const nursingFormFields = {
  NURSING_HI_CLAIM_NUMBER: "hiClaim",
  NURSING_MEDICAL_RECORD_NUMBER: "medicalRecord",
  NURSING_PROVIDER_NUMBER: "providerNumber",
  NURSING_PATIENT_SEX: "sex",
  NURSING_PRINCIPAL_CODE: "principalCode",
  NURSING_PRINCIPAL_DIAGNOSIS: "principalDiagnosis",
  NURSING_PRINCIPAL_DATE: "principalDate",
  NURSING_SURGERY: "surgery",
  NURSING_SURGERY_CODE: "surgeryCode",
  NURSING_SURGERY_DATE: "surgeryDate",
  NURSING_OTHER_DIAGNOSES: "otherDiagnoses",
  NURSING_OTHER_CODES: "otherCodes",
  NURSING_OTHER_DATES: "otherDates",
} as const;

const nursingSelections = {
  NURSING_LIMITATIONS: "functionalLimitations",
  NURSING_ACTIVITIES: "activitiesPermitted",
  NURSING_MENTAL_STATUS: "mentalStatus",
} as const;

const nursingDates = {
  NURSING_VERBAL_SOC_DATE: "verbalSOCDate",
  NURSING_SOC_DATE: "effectiveDate",
  NURSING_CERT_START: "certStartDate",
  NURSING_CERT_END: "certEndDate",
} as const;

type Values<T> = T[keyof T];
export type DraftField = Values<typeof standardFields> | Values<typeof nursingFields> | "summary";

function mappedField<T extends string>(mapping: Record<string, T>, code: string): T | undefined {
  return Object.hasOwn(mapping, code) ? mapping[code] : undefined;
}

export type NursingSelection = Values<typeof nursingSelections>;
export type NursingDate = Values<typeof nursingDates>;

export function assessmentDestination(source: CarePlanSource, item: { code: string; responseType: string }) {
  if (["PHOTO", "SIGNATURE", "BODY_MAP"].includes(item.responseType)) return null;
  const { code } = item;
  if (source === "nursing") {
    const text = mappedField(nursingFields, code);
    if (text) return { kind: "text", field: text } as const;
    const form = mappedField(nursingFormFields, code);
    if (form) {
      if (item.responseType === "ICD10_DIAGNOSIS" && (form === "principalDiagnosis" || form === "otherDiagnoses")) {
        return { kind: "diagnosis", field: form } as const;
      }
      return { kind: "form", field: form } as const;
    }
    const selection = mappedField(nursingSelections, code);
    if (selection) return { kind: "selection", field: selection } as const;
    const date = mappedField(nursingDates, code);
    if (date) return { kind: "date", field: date } as const;
    if (code === "NURSING_PROGNOSIS") return { kind: "prognosis", field: "prognosis" } as const;
  }
  if (source === "standard") {
    const text = mappedField(standardFields, code);
    if (text) return { kind: "text", field: text } as const;
  }
  return { kind: "summary", field: "summary" } as const;
}
