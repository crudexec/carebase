import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  parseAssessmentTemplateSnapshot,
  snapshotToRenderedTemplate,
} from "@/lib/assessments/snapshots";
import { readDiagnosisSelections } from "@/lib/assessments/icd10";
import { formatAssessmentResponseForPdf } from "@/lib/assessments/pdf-format";
import { assessmentDestination, carePlanSource, type DraftField, type NursingDate, type NursingSelection } from "./assessment-destinations";
import { cms485ChartFields, cms485Snapshot } from "./cms-485";

function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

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
    const source = carePlanSource(assessment.template);
    const fields: Partial<Record<DraftField, string>> = {};
    const selections: Partial<Record<NursingSelection, string[]>> = {};
    const dates: Partial<Record<NursingDate, Date>> = {};
    const formOnly: Record<string, string> = {};
    let prognosis: string | undefined;
    const sections: string[] = [];
    for (const section of template.sections) {
      const findings: string[] = [];
      for (const item of section.items) {
        const response = responses.get(item.id);
        if (!response) continue;
        const target = assessmentDestination(source, item);
        if (!target) continue;
        const notes = response.notes?.trim();
        if (target.kind === "diagnosis") {
          const diagnoses = readDiagnosisSelections(response.valueJson ?? response.valueText);
          if (diagnoses.length) {
            if (target.field === "principalDiagnosis") {
              formOnly.principalCode = diagnoses[0].code;
              formOnly.principalDiagnosis = diagnoses[0].description;
            } else {
              formOnly.otherCodes = diagnoses.map(d => d.code).join("\n");
              formOnly.otherDiagnoses = diagnoses.map(d => d.description).join("\n");
            }
          }
          if (notes) findings.push(`${item.question}: ${notes}`);
          continue;
        }
        const lines = formatAssessmentResponseForPdf(item, {
          ...response,
          valueNumber: response.valueNumber?.toNumber() ?? null,
        });
        if (
          !lines.length ||
          (lines.length === 1 && lines[0] === "Not answered")
        )
          continue;
        const answer = target.field === "medications" && response.valueText
          ? response.valueText
          : lines.join("\n");
        const text = notes ? `${answer}\n${notes}` : answer;
        if (target.kind === "text") {
          const key = target.field;
          const label = key === "cert485Orders" || key === "cert485Goals" ||
            (source === "nursing" && (key === "cognitiveStatus" || key === "otherFunctionalLimit"));
          const entry = label ? `${item.question}: ${text}` : text;
          fields[key] = [fields[key], entry].filter(Boolean).join("\n");
          continue;
        }

        const date = target.kind === "date" ? calendarDate(answer) : null;
        if (target.kind === "form") {
          formOnly[target.field] = answer;
        } else if (target.kind === "selection") {
          selections[target.field] = lines;
        } else if (target.kind === "date" && date) {
          dates[target.field] = date;
          formOnly[target.field] = answer;
        } else if (target.kind === "prognosis") {
          prognosis = answer;
        } else {
          findings.push(`${item.question}: ${text}`);
          continue;
        }
        if (notes) findings.push(`${item.question}: ${notes}`);
      }
      if (findings.length)
        sections.push([section.title, ...findings].join("\n"));
    }
    if (assessment.notes?.trim()) sections.push(assessment.notes.trim());
    if (sections.length) fields.summary = sections.join("\n\n");
    const planFields = { ...fields, ...selections, ...(prognosis && { prognosis }) };
    if (!Object.keys(planFields).length && !Object.keys(formOnly).length)
      return {
        error: "The assessment has no recorded findings to carry forward",
        status: 422,
      };

    const { client, company } = assessment;
    const formData = { ...cms485ChartFields(client, company), ...formOnly, ...planFields };
    const carePlan = await tx.carePlan.create({
      data: {
        assessmentId,
        clientId,
        companyId,
        createdById: userId,
        intakeId: assessment.intakeId,
        planNumber: `CP-${crypto.randomUUID()}`,
        status: "DRAFT",
        ...planFields,
        ...dates,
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
