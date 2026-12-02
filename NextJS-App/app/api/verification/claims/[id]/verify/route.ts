import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getAuthenticatedUser,
  isValidObjectId,
  runAndPersistAiVerification,
} from "@/lib/claim-server";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!isValidObjectId(cleanId)) {
      return NextResponse.json(
        { success: false, error: `Claim not found with ID: ${id}` },
        { status: 404 }
      );
    }

    const claim = await prisma.claim.findUnique({ where: { id: cleanId } });
    if (!claim) {
      return NextResponse.json(
        { success: false, error: `Claim not found with ID: ${id}` },
        { status: 404 }
      );
    }

    const isPrivileged = user.role === "reviewer" || user.role === "admin";
    const isOwner = claim.submittedBy === user.id;
    if (!isPrivileged && !isOwner) {
      return NextResponse.json(
        {
          success: false,
          error: "You are not authorized to trigger verification for this claim.",
        },
        { status: 403 }
      );
    }

    await prisma.claim.update({
      where: { id: cleanId },
      data: { status: "IN_VERIFICATION" },
    });

    try {
      const result = await runAndPersistAiVerification(
        claim,
        req.headers.get("Authorization")
      );
      return NextResponse.json({
        success: true,
        message: "Verification pipeline completed.",
        data: result,
      });
    } catch (err: unknown) {
      await prisma.claim.update({
        where: { id: cleanId },
        data: { status: "UNDER_REVIEW" },
      });
      const msg = err instanceof Error ? err.message : "Verification pipeline failed.";
      return NextResponse.json({ success: false, error: msg }, { status: 500 });
    }
  } catch (error: unknown) {
    console.error("[NextJS-App POST /api/verification/claims/[id]/verify Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to trigger verification." },
      { status: 500 }
    );
  }
}
