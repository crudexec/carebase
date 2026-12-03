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
    template: { name: "Care planning", version: 1, sections: [{ title: "Care needs", items }] },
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
