import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasAnyPermission, PERMISSIONS } from "@/lib/permissions";
import { generateCarePlanPDF } from "@/lib/care-plans/pdf";

// GET - Export care plan as PDF download
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { companyId } = session.user;
    const { id } = await params;

    // Check permission
    const canView = hasAnyPermission(session.user.role, [
      PERMISSIONS.CARE_PLAN_VIEW,
      PERMISSIONS.CARE_PLAN_FULL,
    ]);

    if (!canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch care plan with all details
    const carePlan = await prisma.carePlan.findFirst({
      where: {
        id,
        companyId,
      },
      include: {
        company: {
          select: {
            name: true,
            address: true,
            phone: true,
          },
        },
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            dateOfBirth: true,
            address: true, city: true, state: true, zipCode: true,
            physicianAddress: true, primaryDiagnosis: true, diagnosisCodes: true,
            phone: true,
            physicianName: true,
            physicianNpi: true,
            physicianPhone: true,
            physicianFax: true,
          },
        },
        physician: {
          select: {
            firstName: true,
            lastName: true,
            npi: true,
            phone: true,
            fax: true,
          },
        },
        signatureRequests: {
          where: { signerType: "PHYSICIAN", status: "SIGNED" },
          orderBy: { signedAt: "desc" }, take: 1,
          select: { signatureData: true, signedAt: true },
        },
        diagnoses: {
          where: { isActive: true },
          orderBy: { diagnosisType: "asc" },
        },
        orders: {
          where: { isActive: true },
          orderBy: { effectiveDate: "desc" },
        },
      },
    });

    if (!carePlan) {
      return NextResponse.json({ error: "Care plan not found" }, { status: 404 });
    }

    // Generate PDF
    const pdfBuffer = await generateCarePlanPDF(carePlan);

    // Return PDF as download
    const clientName = `${carePlan.client.firstName} ${carePlan.client.lastName}`.replace(/\s+/g, "-");
    const filename = `Care-Plan-${clientName}-${carePlan.planNumber || id}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Error exporting care plan PDF:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to export PDF" },
      { status: 500 }
    );
  }
}
