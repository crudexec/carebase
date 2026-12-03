import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  parseAssessmentTemplateSnapshot,
  snapshotToRenderedTemplate,
} from "@/lib/assessments/snapshots";
import { formatAssessmentResponseForPdf } from "@/lib/assessments/pdf-format";
import { cms485ChartFields, cms485Snapshot } from "./cms-485";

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

type DraftFields = Partial<
  Record<
    (typeof standardFields)[keyof typeof standardFields] | "summary",
    string
  >
>;

export async function generateAssessmentPlan(
  assessmentId: string,
  clientId: string,
  companyId: string,
  userId: string,
  intakeId?: string,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize creation per assessment so retries reopen the clinician's existing draft.
    await tx.$queryRaw`SELECT id FROM "Assessment" WHERE id = ${assessmentId}
      AND "companyId" = ${companyId} AND "clientId" = ${clientId} FOR UPDATE`;
    const assessment = await tx.assessment.findFirst({
      where: { id: assessmentId, companyId, clientId, intakeId },
      include: {
        template: {
          include: {
            sections: {
              orderBy: { displayOrder: "asc" },
              include: { items: { orderBy: { displayOrder: "asc" } } },
            },
          },
        },
        responses: true,
        client: { select: { firstName: true, lastName: true, address: true, city: true, state: true, zipCode: true, dateOfBirth: true, physicianName: true, physicianAddress: true, primaryDiagnosis: true, diagnosisCodes: true } },
        company: { select: { name: true, address: true, phone: true } },
      },
    });
    if (!assessment) return { error: "Assessment not found", status: 404 };
    if (assessment.status !== "COMPLETED")
      return { error: "Complete the assessment first", status: 409 };

    const existing = await tx.carePlan.findFirst({
      where: { assessmentId, clientId, companyId },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return { carePlan: existing, status: 200 };

    const snapshot = parseAssessmentTemplateSnapshot(
      assessment.formSchemaSnapshot,
    );
    const template = snapshot
      ? snapshotToRenderedTemplate(snapshot)
      : assessment.template;
    const responses = new Map(
      assessment.responses.map((response) => [response.itemId, response]),
    );
    const fields: DraftFields = {};
    const sections: string[] = [];
    for (const section of template.sections) {
      const findings: string[] = [];
      for (const item of section.items) {
        const response = responses.get(item.id);
        if (
          !response ||
          ["PHOTO", "SIGNATURE", "BODY_MAP", "ICD10_DIAGNOSIS"].includes(
            item.responseType,
          )
        )
          continue;
        const lines = formatAssessmentResponseForPdf(item, {
          ...response,
          valueNumber: response.valueNumber?.toNumber() ?? null,
        });
        if (
          !lines.length ||
          (lines.length === 1 && lines[0] === "Not answered")
        )
          continue;
        if (response.notes?.trim()) lines.push(response.notes.trim());
        const text = lines.join("\n");
        if (
          assessment.templateId === "carebase-care-planning-v1" &&
          Object.hasOwn(standardFields, item.code)
        ) {
          const key = standardFields[item.code as keyof typeof standardFields];
          const entry = key === "cert485Orders" || key === "cert485Goals" ? `${item.question}: ${text}` : text;
          fields[key] = [fields[key], entry].filter(Boolean).join("\n");
        } else {
          findings.push(`${item.question}: ${text}`);
        }
      }
      if (findings.length)
        sections.push([section.title, ...findings].join("\n"));
    }
    if (assessment.notes?.trim()) sections.push(assessment.notes.trim());
    if (sections.length) fields.summary = sections.join("\n\n");
    if (!Object.keys(fields).length)
      return {
        error: "The assessment has no recorded findings to carry forward",
        status: 422,
      };

    const { client, company } = assessment;
    const formData = { ...cms485ChartFields(client, company), ...fields };
    const carePlan = await tx.carePlan.create({
      data: {
        assessmentId,
        clientId,
        companyId,
        createdById: userId,
        intakeId: assessment.intakeId,
        planNumber: `CP-${crypto.randomUUID()}`,
        status: "DRAFT",
        ...fields,
        isCert485: true,
        formData,
        formSchemaSnapshot: cms485Snapshot({
          name: template.name,
          completedAt: assessment.completedAt?.toISOString() ?? null,
        }) as unknown as Prisma.InputJsonObject,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        action: "CARE_PLAN_GENERATED",
        entityType: "CarePlan",
        entityId: carePlan.id,
        changes: { assessmentId, templateVersion: template.version },
      },
    });
    return { carePlan, status: 201 };
  });
}
