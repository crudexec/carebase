import { isSkilledNursingAssessment } from "@/lib/care-plans/assessment-sources";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { getClientFormTemplateSettings } from "@/lib/client-forms/snapshots";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/intake/[id] - Get single intake with all details
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const intake = await prisma.intake.findFirst({
      where: {
        id,
        companyId: session.user.companyId,
      },
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            dateOfBirth: true,
            phone: true,
            address: true,
            city: true,
            state: true,
            zipCode: true,
            medicaidId: true,
            medicalNotes: true,
          },
        },
        referral: {
          select: {
            id: true,
            prospectFirstName: true,
            prospectLastName: true,
            primaryDiagnosis: true,
            requestedServices: true,
            specialNeeds: true,
          },
        },
        intakeCoordinator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        assessments: {
          include: {
            template: {
              select: {
                id: true,
                name: true,
                version: true,
                companyId: true,
                stateConfigId: true,
                description: true,
                maxScore: true,
              },
            },
            responses: true,
          },
          orderBy: { startedAt: "desc" },
        },
        consents: {
          include: {
            template: {
              select: {
                id: true,
                name: true,
                description: true,
                formType: true,
              },
            },
          },
        },
        carePlans: {
          orderBy: { createdAt: "desc" },
          include: {
            taskTemplates: {
              orderBy: { displayOrder: "asc" },
            },
          },
        },
      },
    });

    if (!intake) {
      return NextResponse.json({ error: "Intake not found" }, { status: 404 });
    }

    // Get company state config
    const companyState = await prisma.companyStateConfig.findFirst({
      where: {
        companyId: session.user.companyId,
        isPrimaryState: true,
      },
      include: {
        stateConfig: true,
      },
    });

    // Keep earlier nursing assessments accessible in the intake where they were started.
    const nursingTemplateIds = intake.assessments
      .filter(assessment => isSkilledNursingAssessment(assessment.template))
      .map(assessment => assessment.template.id);

    const availableTemplates = await prisma.assessmentTemplate.findMany({
      where: {
        AND: { OR: [{ isActive: true }, { id: { in: nursingTemplateIds } }] },
        OR: [
          // State-specific templates
          ...(companyState?.stateConfigId ? [{ stateConfigId: companyState.stateConfigId }] : []),
          // Company-specific templates
          { companyId: session.user.companyId },
          // Global templates (no state or company)
          { stateConfigId: null, companyId: null },
        ],
      },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        isRequired: true,
        sections: {
          select: {
            id: true,
            items: {
              select: { id: true },
            },
          },
        },
      },
      orderBy: [
        { isRequired: "desc" },
        { displayOrder: "asc" },
        { name: "asc" },
      ],
    });

    // Consent step: enabled client form templates and the ones selected for this intake
    const [availableConsentForms, selectedForms, intakeSubmissions] = await Promise.all([
      prisma.formTemplate.findMany({
        where: {
          companyId: session.user.companyId,
          type: "CLIENT_FORM",
          status: "ACTIVE",
          isEnabled: true,
        },
        select: { id: true, name: true, description: true, settings: true },
        orderBy: { name: "asc" },
      }),
      prisma.intakeForm.findMany({
        where: { intakeId: id },
        include: {
          template: {
            select: { id: true, name: true, description: true, settings: true },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.clientFormSubmission.findMany({
        where: { intakeId: id },
        select: { id: true, templateId: true, submittedAt: true },
        orderBy: { submittedAt: "desc" },
      }),
    ]);

    const consentForms = selectedForms.map((form) => {
      const latest = intakeSubmissions.find((sub) => sub.templateId === form.templateId);
      return {
        id: form.id,
        template: {
          id: form.template.id,
          name: form.template.name,
          description: form.template.description,
          isPublic: getClientFormTemplateSettings(form.template.settings).access.isPublic,
        },
        submission: latest
          ? { id: latest.id, submittedAt: latest.submittedAt.toISOString() }
          : null,
      };
    });

    return NextResponse.json({
      intake,
      availableTemplates,
      consentForms,
      availableConsentForms: availableConsentForms.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        isPublic: getClientFormTemplateSettings(template.settings).access.isPublic,
      })),
      stateConfig: companyState?.stateConfig,
    });
  } catch (error) {
    console.error("Error fetching intake:", error);
    return NextResponse.json(
      { error: "Failed to fetch intake" },
      { status: 500 }
    );
  }
}

const updateIntakeSchema = z.object({
  status: z.enum([
    "SCHEDULED",
    "IN_PROGRESS",
    "PENDING_APPROVAL",
    "APPROVED",
    "REJECTED",
    "CANCELLED",
  ]).optional(),
  currentStep: z.number().min(1).optional(),
  scheduledDate: z.string().optional().nullable(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  notes: z.string().optional(),
});

// PATCH /api/intake/[id] - Update intake
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const intake = await prisma.intake.findFirst({
      where: {
        id,
        companyId: session.user.companyId,
      },
    });

    if (!intake) {
      return NextResponse.json({ error: "Intake not found" }, { status: 404 });
    }

    const body = await request.json();
    const validation = updateIntakeSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid input", details: validation.error.issues },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};

    if (validation.data.status) updateData.status = validation.data.status;
    if (validation.data.currentStep !== undefined) updateData.currentStep = String(validation.data.currentStep);
    if (validation.data.notes !== undefined) updateData.notes = validation.data.notes;
    if (validation.data.scheduledDate !== undefined) {
      updateData.scheduledDate = validation.data.scheduledDate
        ? new Date(validation.data.scheduledDate)
        : null;
    }
    if (validation.data.startedAt) {
      updateData.startedAt = new Date(validation.data.startedAt);
    }
    if (validation.data.completedAt) {
      updateData.completedAt = new Date(validation.data.completedAt);
    }

    const updatedIntake = await prisma.intake.update({
      where: { id },
      data: updateData,
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        intakeCoordinator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // Create audit log for status changes
    if (validation.data.status && validation.data.status !== intake.status) {
      await prisma.auditLog.create({
        data: {
          companyId: session.user.companyId,
          userId: session.user.id,
          action: "INTAKE_STATUS_CHANGED",
          entityType: "Intake",
          entityId: id,
          changes: {
            previousStatus: intake.status,
            newStatus: validation.data.status,
          },
        },
      });
    }

    return NextResponse.json({ intake: updatedIntake });
  } catch (error) {
    console.error("Error updating intake:", error);
    return NextResponse.json(
      { error: "Failed to update intake" },
      { status: 500 }
    );
  }
}

// DELETE /api/intake/[id] - Delete intake
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!["ADMIN", "OPS_MANAGER", "CLINICAL_DIRECTOR"].includes(session.user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    const intake = await prisma.intake.findFirst({
      where: {
        id,
        companyId: session.user.companyId,
      },
      include: {
        client: true,
      },
    });

    if (!intake) {
      return NextResponse.json({ error: "Intake not found" }, { status: 404 });
    }

    // Hard delete intake and related records in a transaction
    await prisma.$transaction(async (tx) => {
      // Delete assessment responses first (child of assessments)
      await tx.assessmentResponse.deleteMany({
        where: {
          assessment: { intakeId: id },
        },
      });

      // Delete assessments linked to this intake
      await tx.assessment.deleteMany({
        where: { intakeId: id },
      });

      // Delete consent signatures linked to this intake
      await tx.consentSignature.deleteMany({
        where: { intakeId: id },
      });

      // Delete care plan related records (children of care plans)
      await tx.carePlanTask.deleteMany({
        where: { carePlan: { intakeId: id } },
      });
      await tx.carePlanDiagnosis.deleteMany({
        where: { carePlan: { intakeId: id } },
      });
      await tx.carePlanOrder.deleteMany({
        where: { carePlan: { intakeId: id } },
      });

      // Delete care plans linked to this intake
      await tx.carePlan.deleteMany({
        where: { intakeId: id },
      });

      // Delete the intake
      await tx.intake.delete({
        where: { id },
      });
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        companyId: session.user.companyId,
        userId: session.user.id,
        action: "INTAKE_DELETED",
        entityType: "Intake",
        entityId: id,
        changes: {
          clientName: `${intake.client.firstName} ${intake.client.lastName}`,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting intake:", error);
    return NextResponse.json(
      { error: "Failed to delete intake" },
      { status: 500 }
    );
  }
}
