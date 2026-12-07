import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/claim-server";

export async function GET() {
  try {
    const advisories = await prisma.advisory.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({
      success: true,
      data: { advisories },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App GET /api/advisories Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve advisories." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    if (authUser.role !== "admin") {
      return NextResponse.json(
        { success: false, error: "Access denied. Administrator privileges required." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { title, message, severity = "info" } = body;

    if (!title || typeof title !== "string" || title.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Advisory title must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!message || typeof message !== "string" || message.trim().length < 5) {
      return NextResponse.json(
        { success: false, error: "Advisory message must be at least 5 characters." },
        { status: 400 }
      );
    }

    const validSeverity = ["info", "warning", "urgent"].includes(severity)
      ? severity
      : "info";

    const advisory = await prisma.advisory.create({
      data: {
        title: title.trim(),
        message: message.trim(),
        severity: validSeverity,
        createdBy: authUser.id,
        createdByName: authUser.name || "Platform Administrator",
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Advisory sent to all users.",
        data: { advisory },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("[NextJS-App POST /api/advisories Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send advisory." },
      { status: 500 }
    );
  }
}
