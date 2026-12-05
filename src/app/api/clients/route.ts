import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/db";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { Prisma, ClientStatus } from "@prisma/client";
import { z } from "zod";

const createClientSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  dateOfBirth: z.string().nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  medicalNotes: z.string().nullable().optional(),
  status: z.nativeEnum(ClientStatus).default("PROSPECT"),
  assignedCarerId: z.string().nullable().optional(),
  // Insurance fields
  medicaidId: z.string().max(50).nullable().optional(),
  medicaidPayerId: z.string().max(50).nullable().optional(),
  secondaryInsuranceId: z.string().max(50).nullable().optional(),
  secondaryPayerId: z.string().max(50).nullable().optional(),
  // PCP (Primary Care Physician) fields
  physicianName: z.string().max(200).nullable().optional(),
  physicianNpi: z.string().max(20).nullable().optional(),
  physicianPhone: z.string().max(20).nullable().optional(),
  physicianFax: z.string().max(20).nullable().optional(),
  physicianAddress: z.string().max(500).nullable().optional(),
  // Referral fields
  referralSource: z.string().max(200).nullable().optional(),
  referralDate: z.string().nullable().optional(),
  referringPhysicianName: z.string().max(200).nullable().optional(),
  referringPhysicianNpi: z.string().max(20).nullable().optional(),
  referringPhysicianPhone: z.string().max(20).nullable().optional(),
  referringPhysicianFax: z.string().max(20).nullable().optional(),
  referralNotes: z.string().nullable().optional(),
});

const querySchema = z.object({
  search: z.string().optional(),
  status: z.array(z.nativeEnum(ClientStatus)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// GET /api/clients - List clients
export async function GET(request: Request) {
  try {
    const user = await getAuthUser(request);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check permissions - most roles can view clients
    // Sponsors can also view their associated clients
    const canView =
      hasPermission(user.role, PERMISSIONS.USER_VIEW) ||
      hasPermission(user.role, PERMISSIONS.SCHEDULING_VIEW) ||
      hasPermission(user.role, PERMISSIONS.ONBOARDING_VIEW) ||
      (user.role as string) === "SPONSOR";

    if (!canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const queryValidation = querySchema.safeParse({
      ...Object.fromEntries(searchParams),
      status: searchParams.has("status") ? searchParams.getAll("status") : undefined,
    });

    if (!queryValidation.success) {
      return NextResponse.json(
        { error: "Invalid query parameters", details: queryValidation.error.issues },
        { status: 400 }
      );
    }

    const { search, status, page, limit } = queryValidation.data;

    console.log(`[Clients API] User: id=${user.id}, role=${user.role}, companyId=${user.companyId}`);
    console.log(`[Clients API] Role check: "${user.role}" === "CARER" is ${user.role === "CARER"}`);

    // Build query - scope to company
    const where: Prisma.ClientWhereInput = {
      companyId: user.companyId,
    };

    // For sponsors, only show their associated clients
    if ((user.role as string) === "SPONSOR") {
      console.log(`[Clients API] Entering SPONSOR branch`);
      where.sponsorId = user.id;
    }

    // For carers, only show clients they have been scheduled with
    if (user.role === "CARER") {
      console.log(`[Clients API] Entering CARER branch`);
      // Get all unique client IDs from the carer's shifts
      const carerShifts = await prisma.shift.findMany({
        where: {
          carerId: user.id,
          companyId: user.companyId,
        },
        select: {
          clientId: true,
          companyId: true,
        },
        distinct: ["clientId"],
      });

      // Also check all shifts for this carer regardless of company (for debugging)
      const allCarerShifts = await prisma.shift.findMany({
        where: {
          carerId: user.id,
        },
        select: {
          clientId: true,
          companyId: true,
        },
      });

      console.log(`[Clients API] Carer ${user.id} - shifts with company filter: ${carerShifts.length}`);
      console.log(`[Clients API] Carer ${user.id} - ALL shifts (no company filter): ${allCarerShifts.length}`);
      console.log(`[Clients API] User companyId: ${user.companyId}`);
      console.log(`[Clients API] Shifts companyIds:`, allCarerShifts.map(s => s.companyId));
      console.log(`[Clients API] Client IDs from shifts:`, carerShifts.map(s => s.clientId));

      const clientIds = carerShifts.map((s) => s.clientId);

      // If carer has no shifts, return empty list
      if (clientIds.length === 0) {
        console.log(`[Clients API] No shifts found for carer, returning empty list`);
        return NextResponse.json({
          clients: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
          },
        });
      }

      where.id = { in: clientIds };
    }

    if (status) {
      where.status = { in: status };
    }

    if (search?.trim()) {
      where.AND = search.trim().split(/\s+/).map(part => ({
        OR: [
          { firstName: { contains: part, mode: "insensitive" } },
          { lastName: { contains: part, mode: "insensitive" } },
        ],
      }));
    }

    console.log(`[Clients API] Final where clause:`, JSON.stringify(where, null, 2));

    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dateOfBirth: true,
          address: true,
          phone: true,
          medicalNotes: true,
          status: true,
          createdAt: true,
          // Insurance fields
          medicaidId: true,
          medicaidPayerId: true,
          secondaryInsuranceId: true,
          secondaryPayerId: true,
          // PCP fields
          physicianName: true,
          physicianNpi: true,
          physicianPhone: true,
          physicianFax: true,
          physicianAddress: true,
          // Referral fields
          referralSource: true,
          referralDate: true,
          referringPhysicianName: true,
          referringPhysicianNpi: true,
          referringPhysicianPhone: true,
          referringPhysicianFax: true,
          referralNotes: true,
          sponsor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
          assignedCarer: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: [{ status: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.client.count({ where }),
    ]);

    console.log(`[Clients API] Found ${clients.length} clients (total: ${total})`);

    return NextResponse.json({
      clients: clients.map((c) => ({
        ...c,
        dateOfBirth: c.dateOfBirth?.toISOString() || null,
        createdAt: c.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching clients:", error);
    return NextResponse.json(
      { error: "Failed to fetch clients" },
      { status: 500 }
    );
  }
}

// POST /api/clients - Create a new client
export async function POST(request: Request) {
  try {
    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Sponsors can view their associated clients, but client creation is staff/admin only.
    if ((user.role as string) === "SPONSOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Check permissions
    if (!hasPermission(user.role, PERMISSIONS.USER_MANAGE)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validation = createClientSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid input", details: validation.error.issues },
        { status: 400 }
      );
    }

    const {
      firstName,
      lastName,
      dateOfBirth,
      address,
      phone,
      medicalNotes,
      status,
      assignedCarerId,
      // Insurance fields
      medicaidId,
      medicaidPayerId,
      secondaryInsuranceId,
      secondaryPayerId,
      // PCP fields
      physicianName,
      physicianNpi,
      physicianPhone,
      physicianFax,
      physicianAddress,
      // Referral fields
      referralSource,
      referralDate,
      referringPhysicianName,
      referringPhysicianNpi,
      referringPhysicianPhone,
      referringPhysicianFax,
      referralNotes,
    } = validation.data;

    // Validate assigned carer belongs to company
    if (assignedCarerId) {
      const carer = await prisma.user.findFirst({
        where: {
          id: assignedCarerId,
          companyId: user.companyId,
          role: "CARER",
          isActive: true,
        },
      });

      if (!carer) {
        return NextResponse.json(
          { error: "Invalid carer assignment" },
          { status: 400 }
        );
      }
    }

    // Create client
    const client = await prisma.client.create({
      data: {
        companyId: user.companyId,
        firstName,
        lastName,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        address: address || null,
        phone: phone || null,
        medicalNotes: medicalNotes || null,
        status,
        assignedCarerId: assignedCarerId || null,
        // Insurance fields
        medicaidId: medicaidId || null,
        medicaidPayerId: medicaidPayerId || null,
        secondaryInsuranceId: secondaryInsuranceId || null,
        secondaryPayerId: secondaryPayerId || null,
        // PCP fields
        physicianName: physicianName || null,
        physicianNpi: physicianNpi || null,
        physicianPhone: physicianPhone || null,
        physicianFax: physicianFax || null,
        physicianAddress: physicianAddress || null,
        // Referral fields
        referralSource: referralSource || null,
        referralDate: referralDate ? new Date(referralDate) : null,
        referringPhysicianName: referringPhysicianName || null,
        referringPhysicianNpi: referringPhysicianNpi || null,
        referringPhysicianPhone: referringPhysicianPhone || null,
        referringPhysicianFax: referringPhysicianFax || null,
        referralNotes: referralNotes || null,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        address: true,
        phone: true,
        medicalNotes: true,
        status: true,
        createdAt: true,
        // Insurance fields
        medicaidId: true,
        medicaidPayerId: true,
        secondaryInsuranceId: true,
        secondaryPayerId: true,
        // PCP fields
        physicianName: true,
        physicianNpi: true,
        physicianPhone: true,
        physicianFax: true,
        physicianAddress: true,
        // Referral fields
        referralSource: true,
        referralDate: true,
        referringPhysicianName: true,
        referringPhysicianNpi: true,
        referringPhysicianPhone: true,
        referringPhysicianFax: true,
        referralNotes: true,
        sponsor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        assignedCarer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        companyId: user.companyId,
        userId: user.id,
        action: "CLIENT_CREATED",
        entityType: "Client",
        entityId: client.id,
        changes: {
          firstName,
          lastName,
          status,
        },
      },
    });

    return NextResponse.json(
      {
        client: {
          ...client,
          dateOfBirth: client.dateOfBirth?.toISOString() || null,
          createdAt: client.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating client:", error);
    return NextResponse.json(
      { error: "Failed to create client" },
      { status: 500 }
    );
  }
}
