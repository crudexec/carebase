import type { FormFieldType, Prisma } from "@prisma/client";

export const CMS_485_ID = "cms-485";
export const CMS_485_NAME =
  "Home Health Certification and Plan of Care (CMS-485)";

export const limitations = [
  "Amputation",
  "Bowel/bladder incontinence",
  "Contracture",
  "Hearing",
  "Paralysis",
  "Endurance",
  "Ambulation",
  "Speech",
  "Legally blind",
  "Dyspnea with minimal exertion",
  "Other",
];
export const activities = [
  "Complete bedrest",
  "Bedrest with bathroom privileges",
  "Up as tolerated",
  "Transfer bed/chair",
  "Exercises prescribed",
  "Partial weight bearing",
  "Independent at home",
  "Crutches",
  "Cane",
  "Wheelchair",
  "Walker",
  "No restrictions",
  "Other",
];
export const mentalStates = [
  "Oriented",
  "Comatose",
  "Forgetful",
  "Depressed",
  "Disoriented",
  "Lethargic",
  "Agitated",
  "Other",
];
export const prognoses = ["Poor", "Guarded", "Fair", "Good", "Excellent"];

function field(
  id: string,
  label: string,
  type: FormFieldType = "TEXT_LONG",
  options?: string[],
) {
  return {
    id,
    label,
    type,
    config: options ? { options } : {},
    required: [
      "certStartDate",
      "certEndDate",
      "cert485Orders",
      "cert485Goals",
    ].includes(id),
  };
}

function section(
  id: string,
  title: string,
  fields: ReturnType<typeof field>[],
  description: string | null = null,
) {
  return {
    id,
    title,
    description,
    fields: fields.map((f, order) => ({ ...f, order })),
  };
}

const sections = [
  section("identification", "Patient, agency and certification period", [
    field("hiClaim", "1. Patient’s HI claim number", "TEXT_SHORT"),
    field("effectiveDate", "2. Start of care date", "DATE"),
    field("certStartDate", "3. Certification period from", "DATE"),
    field("certEndDate", "3. Certification period to", "DATE"),
    field("medicalRecord", "4. Medical record number", "TEXT_SHORT"),
    field("providerNumber", "5. Provider number", "TEXT_SHORT"),
    field("patient", "6. Patient’s name and address"),
    field("provider", "7. Provider’s name, address and telephone number"),
    field("birthDate", "8. Date of birth", "DATE"),
    field("sex", "9. Sex", "SINGLE_CHOICE", ["M", "F"]),
  ]),
  section("clinical", "Medications, diagnoses and care needs", [
    field("medications", "10. Medications, dose, frequency, route and changes", "MEDICATION_LIST"),
    field(
      "principalCode",
      "11. Principal diagnosis code (ICD-10-CM)",
      "TEXT_SHORT",
    ),
    field("principalDiagnosis", "11. Principal diagnosis"),
    field("principalDate", "11. Diagnosis date", "DATE"),
    field(
      "surgeryCode",
      "12. Surgical procedure code and coding system",
      "TEXT_SHORT",
    ),
    field("surgery", "12. Surgical procedure"),
    field("surgeryDate", "12. Procedure date", "DATE"),
    field("otherCodes", "13. Other pertinent diagnosis codes (ICD-10-CM)"),
    field("otherDiagnoses", "13. Other pertinent diagnoses"),
    field("otherDates", "13. Other diagnosis dates"),
    field("dmeSupplies", "14. DME and supplies"),
    field("safetyMeasures", "15. Safety measures"),
    field("nutritionalRequirements", "16. Nutritional requirements"),
    field("allergies", "17. Allergies"),
  ]),
  section("function", "Function, mental status and prognosis", [
    field(
      "functionalLimitations",
      "18A. Functional limitations",
      "MULTIPLE_CHOICE",
      limitations,
    ),
    field("otherFunctionalLimit", "18A. Additional functional findings"),
    field(
      "activitiesPermitted",
      "18B. Activities permitted",
      "MULTIPLE_CHOICE",
      activities,
    ),
    field("otherActivitiesPermit", "18B. Other activities"),
    field("mentalStatus", "19. Mental status", "MULTIPLE_CHOICE", mentalStates),
    field("cognitiveStatus", "19. Additional cognitive findings"),
    field("prognosis", "20. Prognosis", "SINGLE_CHOICE", prognoses),
  ]),
  section("plan", "Orders and goals", [
    field(
      "cert485Orders",
      "21. Orders for discipline and treatments, including amount, frequency and duration",
    ),
    field(
      "cert485Goals",
      "22. Goals, rehabilitation potential and discharge plans",
    ),
  ]),
  section(
    "certification",
    "Certification and signatures",
    [
      field("nurseSignature", "23. Nurse’s signature", "SIGNATURE"),
      field("verbalSOCDate", "23. Date of verbal start of care", "DATE"),
      field("attendingPhysician", "24. Physician’s name and address"),
      field(
        "signatureReceivedDate",
        "25. Date agency received signed plan",
        "DATE",
      ),
      field(
        "physicianSignature",
        "27. Attending physician’s signature",
        "SIGNATURE",
      ),
      field("physicianSignedDate", "27. Date signed", "DATE"),
    ],
    "See items 26 and 28 on the CMS-485 for the physician certification and penalty statements.",
  ),
  section("additional", "Additional assessment findings", [
    field("summary", "Clinical findings"),
    field("caregiverNeeds", "Caregiver support and training"),
    field("carePreferences", "Patient preferences"),
    field("dischargePlan", "Additional discharge planning"),
  ]),
].map((s, order) => ({ ...s, order }));

// Read the printed box number from the same field label used by the plan editor.
const boxNumbers = new Map(sections.flatMap(section =>
  section.fields.map(field => {
    const box = /^(\d+[AB]?)\./.exec(field.label)?.[1];
    return [field.id, box] as const;
  }),
));

export function cms485BoxNumber(field: string) {
  return boxNumbers.get(field);
}

export function cms485ChartFields(
  client: {
    firstName: string;
    lastName: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    zipCode?: string | null;
    dateOfBirth: Date | null;
    physicianName?: string | null;
    physicianAddress?: string | null;
    primaryDiagnosis?: string | null;
    diagnosisCodes?: string[];
  },
  company: { name: string; address: string | null; phone: string | null },
) {
  return {
    patient: [
      `${client.firstName} ${client.lastName}`,
      client.address,
      [client.city, client.state, client.zipCode].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join("\n"),
    provider: [company.name, company.address, company.phone]
      .filter(Boolean)
      .join("\n"),
    birthDate: client.dateOfBirth?.toISOString().slice(0, 10) ?? "",
    attendingPhysician: [client.physicianName, client.physicianAddress]
      .filter(Boolean)
      .join("\n"),
    principalCode: client.primaryDiagnosis ?? "",
    otherCodes:
      client.diagnosisCodes
        ?.filter((code) => code !== client.primaryDiagnosis)
        .join("\n") ?? "",
  };
}

export function cms485Snapshot(sourceAssessment: unknown = null) {
  return {
    templateId: CMS_485_ID,
    templateName: CMS_485_NAME,
    version: 2,
    sections,
    sourceAssessment,
  };
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

// Previously generated drafts may already have clinician edits. Keep their extra fields
// accessible, and retain the original snapshot for plans that have left draft status.
export function legacy485Snapshot(plan: {
  assessmentId?: string | null;
  status: string;
  formSchemaSnapshot?: Prisma.JsonValue | null;
}) {
  const old = asRecord(plan.formSchemaSnapshot);
  if (
    plan.status !== "DRAFT" ||
    !plan.assessmentId ||
    !old.sourceAssessment ||
    old.templateId !== "standard-care-plan"
  )
    return null;
  const current = cms485Snapshot(old.sourceAssessment);
  const ids = new Set(sections.flatMap((s) => s.fields.map((f) => f.id)));
  const previous = Array.isArray(old.sections)
    ? old.sections.flatMap((s) => (Array.isArray(s.fields) ? s.fields : []))
    : [];
  const extras = previous.filter((f) => !ids.has(f.id));
  return {
    ...current,
    sections: [
      ...sections,
      ...(extras.length
        ? [
            {
              id: "previous",
              title: "Previous plan fields",
              description: null,
              order: sections.length,
              fields: extras,
            },
          ]
        : []),
    ],
  };
}

// Older generated summaries stored the original question labels followed by the answer.
// Preserve the full reviewed summary, and only copy unambiguous, labelled answers.
export function legacy485Values(values: unknown) {
  const data = asRecord(values);
  if (typeof data.summary !== "string") return data;
  const block = data.summary
    .split("\n\n")
    .find((part) => part.startsWith("Goals and planned services\n"));
  if (!block) return data;
  const lines = block.split("\n").slice(1);
  const orderLabels = [
    "Planned interventions and responsible discipline",
    "Planned visit frequency and duration",
  ];
  const goalLabels = [
    "Patient goals and expected outcomes",
    "Discharge plan and criteria",
  ];
  const hasLabel = (line: string, labels: string[]) =>
    labels.some((label) => line.startsWith(label + ": "));
  if (!lines.every((line) => hasLabel(line, [...orderLabels, ...goalLabels])))
    return data;
  const orders = lines.filter((line) => hasLabel(line, orderLabels)).join("\n");
  const goals = lines.filter((line) => hasLabel(line, goalLabels)).join("\n");
  return {
    ...(orders ? { cert485Orders: orders } : {}),
    ...(goals ? { cert485Goals: goals } : {}),
    ...data,
  };
}
