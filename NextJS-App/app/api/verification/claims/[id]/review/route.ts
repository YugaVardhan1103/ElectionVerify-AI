import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getAuthenticatedUser,
  formatClaimForClient,
  isValidObjectId,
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

    if (user.role !== "reviewer" && user.role !== "admin") {
      return NextResponse.json(
        { success: false, error: "Access denied. Reviewer or Admin role required." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!isValidObjectId(cleanId)) {
      return NextResponse.json(
        { success: false, error: "Invalid claim identifier." },
        { status: 400 }
      );
    }

    const claim = await prisma.claim.findUnique({
      where: { id: cleanId },
      include: { verificationReport: true },
    });

    if (!claim) {
      return NextResponse.json(
        { success: false, error: "Claim not found." },
        { status: 404 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { decision, verdictId, notes = "" } = body;

    if (!["APPROVED", "REVISED", "REQUIRES_FURTHER_INVESTIGATION"].includes(decision)) {
      return NextResponse.json(
        { success: false, error: "Invalid review decision." },
        { status: 400 }
      );
    }

    const finalVerdictId =
      decision === "REVISED" && verdictId
        ? verdictId
        : claim.verdictId || claim.verificationReport?.verdictId || "INSUFFICIENT_EVIDENCE";

    const reviewStatus =
      decision === "REQUIRES_FURTHER_INVESTIGATION"
        ? "REQUIRES_FURTHER_INVESTIGATION"
        : decision === "REVISED"
        ? "REVISED"
        : "APPROVED";

    const humanReview = {
      isReviewed: true,
      decision,
      reviewerId: user.id,
      reviewerName: user.name || "Authorized Reviewer",
      revisedVerdictId: decision === "REVISED" ? finalVerdictId : null,
      notes: typeof notes === "string" ? notes.trim() : "",
      reviewedAt: new Date(),
    };

    await prisma.verificationReport.upsert({
      where: { claimId: cleanId },
      create: {
        claimId: cleanId,
        verdictId: finalVerdictId,
        originalAiVerdictId: claim.verdictId || finalVerdictId,
        finalVerdictId,
        reviewStatus,
        summary: "Human reviewer assessment recorded.",
        assessment: humanReview.notes || "Reviewed by authorized election reviewer.",
        evidenceAssessment: "",
        supportingEvidence: [],
        contradictingEvidence: [],
        sources: [],
        humanReview,
      },
      update: {
        verdictId: finalVerdictId,
        finalVerdictId,
        reviewStatus,
        humanReview,
      },
    });

    const updatedClaim = await prisma.claim.update({
      where: { id: cleanId },
      data: {
        verdictId: finalVerdictId,
        reviewStatus,
        status:
          decision === "REQUIRES_FURTHER_INVESTIGATION"
            ? "UNDER_REVIEW"
            : "COMPLETED",
      },
      include: { verificationReport: true },
    });

    const formatted = formatClaimForClient(updatedClaim);
    return NextResponse.json({
      success: true,
      message: "Human review recorded successfully.",
      data: {
        claim: formatted,
        report: formatted?.verificationReport || null,
      },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App POST /api/verification/claims/[id]/review Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit human review." },
      { status: 500 }
    );
  }
}
