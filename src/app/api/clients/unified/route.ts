import { NextResponse } from "next/server";
import { clientDiagnosisData, clientDiagnosisFields } from "@/lib/client-primary-diagnosis";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ClientStatus } from "@prisma/client";
import { z } from "zod";

const unifiedFormSchema = z.object({
  mode: z.literal("client"),
  referralId: z.never().optional(),
  data: z.object({
    // Basic Info (Step 1)
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    status: z.nativeEnum(ClientStatus).optional(),
    dateOfBirth: z.string().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zipCode: z.string().optional(),
    // Care Needs (Step 2)
    ...clientDiagnosisFields,
    // Referral Source (Step 3)
    referralSourceId: z.string().optional(),
    referralSourceOther: z.string().optional(),
    referralDate: z.string().optional(),
    reason: z.string().optional(),
    // Full Profile (Step 4)
    emergencyContact: z.string().optional(),
    emergencyPhone: z.string().optional(),
    emergencyRelation: z.string().optional(),
    medicaidId: z.string().optional(),
    medicaidPayerId: z.string().optional(),
    secondaryInsuranceId: z.string().optional(),
    secondaryPayerId: z.string().optional(),
    insuranceInfo: z.string().optional(),
    physicianName: z.string().optional(),
    physicianNpi: z.string().optional(),
    physicianPhone: z.string().optional(),
    physicianFax: z.string().optional(),
    physicianAddress: z.string().optional(),
    medicalNotes: z.string().optional(),
    assignedCarerId: z.string().optional(),
  }),
});

// POST /api/clients/unified - Create a client
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check permissions
    if (
      !["ADMIN", "OPS_MANAGER", "CLINICAL_DIRECTOR", "STAFF"].includes(
        session.user.role
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validation = unifiedFormSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid input", details: validation.error.issues },
        { status: 400 }
      );
    }

    const { data } = validation.data;
    let sourceName = data.referralSourceOther || undefined;
    if (data.referralSourceId && data.referralSourceId !== "OTHER") {
      const source = await prisma.referralSourceRecord.findFirst({
        where: { id: data.referralSourceId, companyId: session.user.companyId, isActive: true },
        select: { name: true },
      });
      if (!source) {
        return NextResponse.json({ error: "Referral source unavailable" }, { status: 400 });
      }
      sourceName = source.name;
    }
    const diagnosis = await clientDiagnosisData(data);
    const client = await prisma.client.create({
      data: {
        companyId: session.user.companyId,
        firstName: data.firstName,
        lastName: data.lastName,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
        phone: data.phone,
        address: data.address,
        city: data.city,
        state: data.state,
        zipCode: data.zipCode,
        medicaidId: data.medicaidId,
        medicaidPayerId: data.medicaidPayerId,
        secondaryInsuranceId: data.secondaryInsuranceId,
        secondaryPayerId: data.secondaryPayerId,
        ...diagnosis,
        physicianName: data.physicianName,
        physicianNpi: data.physicianNpi,
        physicianPhone: data.physicianPhone,
        physicianFax: data.physicianFax,
        physicianAddress: data.physicianAddress,
        medicalNotes: data.medicalNotes,
        assignedCarerId: data.assignedCarerId || undefined,
        referralSource: sourceName,
        referralDate: data.referralDate ? new Date(data.referralDate) : undefined,
        referralNotes: data.reason,
        status: data.status || "PROSPECT",
      },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        companyId: session.user.companyId,
        userId: session.user.id,
        action: "CLIENT_CREATED",
        entityType: "Client",
        entityId: client.id,
        changes: {
          clientName: `${data.firstName} ${data.lastName}`,
          source: "unified_form",
        },
      },
    });

    return NextResponse.json(
      {
        type: "client",
        id: client.id,
        client,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating client:", error);
    return NextResponse.json(
      { error: "Failed to save" },
      { status: 500 }
    );
  }
}
