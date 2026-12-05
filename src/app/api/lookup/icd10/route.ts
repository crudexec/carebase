import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

import { searchIcd10 } from "@/lib/icd10-lookup";

// GET /api/lookup/icd10?terms=diabetes&maxList=20
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const terms = searchParams.get("terms");
    const maxList = parseInt(searchParams.get("maxList") || "20", 10);

    if (!terms || terms.trim().length < 2) {
      return NextResponse.json(
        { error: "Search terms must be at least 2 characters" },
        { status: 400 }
      );
    }

    try {
      return NextResponse.json(await searchIcd10(terms, Math.min(Math.max(maxList || 20, 1), 100)));
    } catch (error) {
      console.error("ICD-10 provider unavailable:", error);
      return NextResponse.json({ error: "Failed to fetch ICD-10 codes from NIH API" }, { status: 502 });
    }
  } catch (error) {
    console.error("Error fetching ICD-10 codes:", error);
    return NextResponse.json(
      { error: "Failed to fetch ICD-10 codes" },
      { status: 500 }
    );
  }
}
