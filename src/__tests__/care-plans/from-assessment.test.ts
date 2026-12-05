/** @jest-environment node */
import { generateAssessmentPlan } from "@/lib/care-plans/from-assessment";
import { prisma } from "@/lib/db";

jest.mock("@/lib/db", () => ({ prisma: { $transaction: jest.fn() } }));

const tx = {
  $queryRaw: jest.fn(),
  assessment: { findFirst: jest.fn() },
  carePlan: { findFirst: jest.fn(), create: jest.fn() },
  auditLog: { create: jest.fn() },
};

const items = [
  { id: "a", code: "CPA_ALLERGIES", question: "Recorded allergies" },
  { id: "g", code: "CPA_GOALS", question: "Patient goals" },
  { id: "m", code: "CPA_MEDICATIONS", question: "Current medications" },
].map(item => ({ ...item, responseType: "TEXT_LONG", minValue: null, maxValue: null }));

beforeEach(() => {
  jest.resetAllMocks();
  (prisma.$transaction as jest.Mock).mockImplementation(work => work(tx));
  tx.assessment.findFirst.mockResolvedValue({
    status: "COMPLETED",
    client: { firstName: "Pat", lastName: "Example" }, company: { name: "Example Care" },
    templateId: "carebase-care-planning-v1",
    template: { id: "carebase-care-planning-v1", name: "Care planning", version: 1, sections: [{ title: "Care needs", items }] },
    responses: [
      { itemId: "a", valueText: "Reviewed allergy", valueNumber: null },
      { itemId: "g", valueText: "Prepare breakfast", valueNumber: null },
    ],
  });
  tx.carePlan.create.mockResolvedValue({ id: "draft" });
});

test("copies documented answers into the editor and printable plan, leaving unanswered fields empty", async () => {
  const result = await generateAssessmentPlan("source", "client", "agency", "clinician");
  expect(result.status).toBe(201);
  const data = tx.carePlan.create.mock.calls[0][0].data;
  expect(data).toMatchObject({
    assessmentId: "source", clientId: "client", companyId: "agency", status: "DRAFT",
    allergies: "Reviewed allergy", cert485Goals: "Patient goals: Prepare breakfast",
    isCert485: true, formSchemaSnapshot: { templateId: "cms-485" },
    formData: { patient: "Pat Example", allergies: "Reviewed allergy", cert485Goals: "Patient goals: Prepare breakfast" },
  });
  expect(data.formData).not.toHaveProperty("medications");
});

test("reopening an assessment's plan never replaces reviewed findings", async () => {
  tx.carePlan.findFirst.mockResolvedValue({ id: "reviewed" });
  expect(await generateAssessmentPlan("source", "client", "agency", "clinician"))
    .toEqual({ carePlan: { id: "reviewed" }, status: 200 });
  expect(tx.carePlan.create).not.toHaveBeenCalled();
});

test("fills the identification boxes and verbal order date from nursing answers", async () => {
  const source = await tx.assessment.findFirst();
  source.templateId = source.template.id = "carebase-skilled-nursing-v2";
  const answers = [
    ["NURSING_HI_CLAIM_NUMBER", "TEXT_SHORT", "01A23B"],
    ["NURSING_MEDICAL_RECORD_NUMBER", "TEXT_SHORT", "000042"],
    ["NURSING_PROVIDER_NUMBER", "TEXT_SHORT", "000015"],
    ["NURSING_PATIENT_SEX", "SINGLE_CHOICE", "F"],
    ["NURSING_VERBAL_SOC_DATE", "DATE", "2026-12-02"],
    ["NURSING_SOC_DATE", "DATE", "2026-12-04"],
  ];
  source.template.sections[0].items = answers.map(([code, responseType]) =>
    ({ ...items[0], id: code, code, responseType }));
  source.responses = answers.map(([itemId, , valueText]) => ({ itemId, valueText }));
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  const draft = tx.carePlan.create.mock.calls[0][0].data;
  expect(draft.formData).toMatchObject({
    hiClaim: "01A23B", medicalRecord: "000042", providerNumber: "000015", sex: "F",
    verbalSOCDate: "2026-12-02", effectiveDate: "2026-12-04",
  });
  expect(draft.verbalSOCDate).toEqual(new Date("2026-12-02"));
  expect(draft.summary).toBeUndefined();
});

test("scopes the selected source to its client, agency and intake before reading answers", async () => {
  tx.assessment.findFirst.mockResolvedValue(null);
  const result = await generateAssessmentPlan("wrong-source", "client", "agency", "clinician", "intake");
  expect(result.status).toBe(404);
  expect(tx.assessment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: "wrong-source", clientId: "client", companyId: "agency", intakeId: "intake" },
  }));
  expect(tx.carePlan.create).not.toHaveBeenCalled();
});

test("places each recorded intervention and its visit frequency in box 21", async () => {
  const assessment = await tx.assessment.findFirst();
  assessment.template.sections[0].items = [
    { ...items[0], id: "i", code: "CPA_INTERVENTIONS", question: "Interventions" },
    { ...items[0], id: "f", code: "CPA_FREQUENCY", question: "Frequency" },
  ];
  assessment.responses = [
    { itemId: "i", valueText: "Review transfer technique", valueNumber: null },
    { itemId: "f", valueText: "Once weekly", valueNumber: null },
  ];
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  const { formData, cert485Orders } = tx.carePlan.create.mock.calls[0][0].data;
  expect(cert485Orders).toEqual("Interventions: Review transfer technique\nFrequency: Once weekly");
  expect(formData.cert485Orders).toEqual(cert485Orders);
  expect(formData.physicianSignature).toBeUndefined();
});

test("upgrades earlier assessment drafts while retaining reviewed answers and finalized forms", async () => {
  const { legacy485Snapshot, legacy485Values } = await import("@/lib/care-plans/cms-485");
  const previous = { templateId: "standard-care-plan", sourceAssessment: { name: "Care planning" }, sections: [] };
  expect(legacy485Snapshot({ assessmentId: "a", status: "DRAFT", formSchemaSnapshot: previous })?.templateId).toBe("cms-485");
  expect(legacy485Snapshot({ assessmentId: "a", status: "ACTIVE", formSchemaSnapshot: previous })).toBeNull();
  const summary = "Goals and planned services\nPatient goals and expected outcomes: Independent transfers\nPlanned visit frequency and duration: Weekly";
  expect(legacy485Values({ summary, cert485Goals: "Reviewed goal" })).toMatchObject({
    summary, cert485Goals: "Reviewed goal", cert485Orders: "Planned visit frequency and duration: Weekly",
  });
});

test.each([
  ["carebase-skilled-nursing-v2", 2, null, true],
  ["old-installed-id", 1, null, true],
  ["agency-copy", 1, "agency", false],
])("maps nursing interventions by template identity (%s)", async (id, version, companyId, mapped) => {
  const source = await tx.assessment.findFirst();
  source.templateId = id;
  Object.assign(source.template, { id, version, name: "Skilled Nursing Assessment", companyId, stateConfigId: null });
  source.template.sections[0].items = [
    { ...items[0], id: "i", code: "NURSING_INTERVENTIONS", question: "Planned Nursing Interventions",
      responseType: "MULTIPLE_CHOICE", responseOptions: [{ value: "wound_care", label: "Wound Care" }] },
    { ...items[0], id: "f", code: "NURSING_VISIT_FREQUENCY", question: "Recommended Visit Frequency" },
    { ...items[0], id: "h", code: "NURSING_HOMEBOUND", question: "Homebound justification" },
  ];
  source.responses = [
    { itemId: "i", valueText: "wound_care" },
    { itemId: "f", valueText: "Twice weekly" },
    { itemId: "h", valueText: "Needs assistance on stairs" },
  ];
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  const { formData } = tx.carePlan.create.mock.calls[0][0].data;
  expect(formData.summary).toContain("Homebound justification: Needs assistance on stairs");
  if (mapped) {
    expect(formData.cert485Orders).toBe("Planned Nursing Interventions: Wound Care\nRecommended Visit Frequency: Twice weekly");
  } else {
    expect(formData.cert485Orders).toBeUndefined();
    expect(formData.summary).toContain("Planned Nursing Interventions: Wound Care");
  }
  expect(formData.cert485Goals).toBeUndefined();
});

test("keeps nursing selections, dates and diagnoses editable and carries only documented goals", async () => {
  const source = await tx.assessment.findFirst();
  source.templateId = source.template.id = "carebase-skilled-nursing-v2";
  source.client.primaryDiagnosis = "chart-code";
  const answers = [
    ["NURSING_CERT_START", "DATE", "2026-12-03"],
    ["NURSING_PRINCIPAL_DIAGNOSIS", "TEXT_LONG", "Documented diagnosis"],
    ["NURSING_ACTIVITIES", "MULTIPLE_CHOICE", "Walker,Up as tolerated"],
    ["NURSING_PROGNOSIS", "SINGLE_CHOICE", "Fair"],
    ["NURSING_GOALS", "TEXT_LONG", "Transfers independently by day 30"],
  ];
  source.template.sections[0].items = answers.map(([code, responseType]) =>
    ({ ...items[0], id: code, code, question: code, responseType }));
  source.responses = answers.map(([itemId, , valueText]) =>
    ({ itemId, valueText, notes: itemId === "NURSING_ACTIVITIES" ? "Reviewed with patient" : null }));
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  const draft = tx.carePlan.create.mock.calls[0][0].data;
  expect(draft).toMatchObject({
    certStartDate: new Date("2026-12-03"), prognosis: "Fair", activitiesPermitted: ["Walker", "Up as tolerated"],
    formData: { certStartDate: "2026-12-03", principalDiagnosis: "Documented diagnosis",
      principalCode: "chart-code", activitiesPermitted: ["Walker", "Up as tolerated"], prognosis: "Fair",
      cert485Goals: "NURSING_GOALS: Transfers independently by day 30" },
  });
  expect(draft.summary).toContain("Reviewed with patient");
  expect(draft).not.toHaveProperty("principalDiagnosis");
  expect(draft.formData).not.toHaveProperty("certEndDate");
});

test("fills CMS-485 boxes 11 and 13 from selected diagnosis codes and descriptions in order", async () => {
  const source = await tx.assessment.findFirst();
  source.templateId = source.template.id = "carebase-skilled-nursing-v2";
  source.client.primaryDiagnosis = "old-chart-code";
  source.template.sections[0].items = [
    { ...items[0], id: "primary", code: "NURSING_PRINCIPAL_DIAGNOSIS", responseType: "ICD10_DIAGNOSIS" },
    { ...items[0], id: "others", code: "NURSING_OTHER_DIAGNOSES", responseType: "ICD10_DIAGNOSIS" },
  ];
  source.responses = [
    { itemId: "primary", valueJson: [{ code: "I10", description: "Essential (primary) hypertension" }] },
    { itemId: "others", valueText: JSON.stringify([
      { code: "R26.2", description: "Difficulty in walking, not elsewhere classified" },
      { code: "R53.1", description: "Weakness" },
    ]) },
  ];
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  expect(tx.carePlan.create.mock.calls[0][0].data.formData).toMatchObject({
    principalCode: "I10", principalDiagnosis: "Essential (primary) hypertension",
    otherCodes: "R26.2\nR53.1", otherDiagnoses: "Difficulty in walking, not elsewhere classified\nWeakness",
  });
});

test("transfers both medications and their instructions from the nursing assessment into Box 10", async () => {
  const source = await tx.assessment.findFirst();
  source.templateId = source.template.id = "carebase-skilled-nursing-v2";
  source.template.sections[0].items = [
    { ...items[2], code: "NURSING_MEDICATIONS", responseType: "MEDICATION_LIST" },
  ];
  const medications = [
    "Medication: First product", "Dose: First dose", "Frequency: Daily", "Route: Oral", "Changes: Reviewed",
    "Medication: Second product", "Dose: Second dose", "Frequency: As recorded", "Route: Topical", "Changes:",
    "Earlier medication notes.\n\nSecond paragraph.",
  ].join("\n");
  source.responses = [{ itemId: items[2].id, valueText: medications }];
  await generateAssessmentPlan("source", "client", "agency", "clinician");
  const draft = tx.carePlan.create.mock.calls[0][0].data;
  expect(draft.medications).toBe(medications);
  expect(draft.formData.medications).toBe(medications);
  expect(draft.formSchemaSnapshot.sections.flatMap((s: { fields: unknown[] }) => s.fields))
    .toEqual(expect.arrayContaining([expect.objectContaining({ id: "medications", type: "MEDICATION_LIST" })]));
});
