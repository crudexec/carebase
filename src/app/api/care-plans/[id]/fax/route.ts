import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasAnyPermission, PERMISSIONS } from "@/lib/permissions";
import { sendFax } from "@/lib/sinch";
import { generateCarePlanPDF } from "@/lib/care-plans/pdf";

// POST - Send care plan as fax to physician
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { companyId, id: userId } = session.user;
    const { id } = await params;

    // Parse request body
    const body = await request.json();
    const { toNumber, recipientName } = body;

    if (!toNumber) {
      return NextResponse.json(
        { error: "Fax number is required" },
        { status: 400 }
      );
    }

    // Check permission
    const canSendFax = hasAnyPermission(session.user.role, [
      PERMISSIONS.CARE_PLAN_FULL,
      PERMISSIONS.FAX_SEND,
    ]);

    if (!canSendFax) {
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

    // Format fax number to E.164
    const formattedFaxNumber = formatToE164(toNumber);
    if (!formattedFaxNumber) {
      return NextResponse.json(
        { error: "Invalid fax number format" },
        { status: 400 }
      );
    }

    // Generate PDF
    const pdfBuffer = await generateCarePlanPDF(carePlan);

    // Get the app URL for webhook callback
    const webhookBaseUrl =
      process.env.SINCH_WEBHOOK_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXTAUTH_URL ||
      "";

    const isProductionUrl = webhookBaseUrl &&
      !webhookBaseUrl.includes("localhost") &&
      !webhookBaseUrl.includes("127.0.0.1");

    const callbackUrl = isProductionUrl
      ? `${webhookBaseUrl.replace(/\/$/, "")}/api/fax/webhook`
      : undefined;

    // Create fax record
    const faxRecord = await prisma.faxRecord.create({
      data: {
        direction: "OUTBOUND",
        toNumber: formattedFaxNumber,
        fromNumber: process.env.SINCH_FAX_NUMBER || "",
        status: "QUEUED",
        documentType: "CARE_PLAN",
        documentId: id,
        documentName: `Care Plan - ${carePlan.client.firstName} ${carePlan.client.lastName}`,
        recipientName: recipientName || carePlan.client.physicianName || undefined,
        recipientType: "PHYSICIAN",
        companyId,
        sentById: userId,
        carePlanId: id,
        clientId: carePlan.client.id,
      },
    });

    try {
      // Send fax via Sinch
      const clientName = `${carePlan.client.firstName}-${carePlan.client.lastName}`.replace(/\s+/g, "-");

      const sinchResponse = await sendFax({
        to: formattedFaxNumber,
        file: pdfBuffer,
        fileName: `care-plan-${clientName}-${carePlan.planNumber || id}.pdf`,
        headerText: `Care Plan - ${carePlan.client.firstName} ${carePlan.client.lastName}`,
        ...(callbackUrl && { callbackUrl }),
      });

      // Update fax record with Sinch fax ID
      const updatedFaxRecord = await prisma.faxRecord.update({
        where: { id: faxRecord.id },
        data: {
          sinchFaxId: sinchResponse.id,
          status: sinchResponse.status === "QUEUED" ? "QUEUED" : "IN_PROGRESS",
          numberOfPages: sinchResponse.numberOfPages,
        },
      });

      // Update care plan signature sent date
      await prisma.carePlan.update({
        where: { id },
        data: {
          signatureSentDate: new Date(),
        },
      });

      // Create audit log
      await prisma.auditLog.create({
        data: {
          companyId,
          userId,
          action: "CARE_PLAN_FAXED",
          entityType: "CarePlan",
          entityId: id,
          changes: {
            faxRecordId: faxRecord.id,
            toNumber: formattedFaxNumber,
            recipientName: recipientName || carePlan.client.physicianName,
            sinchFaxId: sinchResponse.id,
          },
        },
      });

      return NextResponse.json({
        success: true,
        faxRecord: updatedFaxRecord,
        message: "Fax queued successfully",
      });
    } catch (sinchError) {
      // Update fax record with error
      await prisma.faxRecord.update({
        where: { id: faxRecord.id },
        data: {
          status: "FAILED",
          errorMessage: sinchError instanceof Error ? sinchError.message : "Unknown error",
        },
      });

      throw sinchError;
    }
  } catch (error) {
    console.error("Error sending care plan fax:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send fax" },
      { status: 500 }
    );
  }
}

// Helper function to format phone number to E.164
function formatToE164(phone: string): string | null {
  // Remove all non-digit characters except leading +
  let digits = phone.replace(/[^\d+]/g, "");

  // If starts with +, keep it
  if (digits.startsWith("+")) {
    digits = digits.substring(1);
  }

  // If already starts with 1 and has 11 digits, add +
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+${digits}`;
  }

  // If 10 digits, assume US number and add +1
  if (digits.length === 10) {
    return `+1${digits}`;
  }

  // If already in correct format (11+ digits)
  if (digits.length >= 11) {
    return `+${digits}`;
  }

  return null;
}
