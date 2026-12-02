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
    allergies: "Reviewed allergy", summary: "Care needs\nPatient goals: Prepare breakfast",
    formData: { allergies: "Reviewed allergy", summary: "Care needs\nPatient goals: Prepare breakfast" },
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
