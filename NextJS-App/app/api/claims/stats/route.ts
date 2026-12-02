import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/claim-server";

const EMPTY_STATS = {
  totalClaims: 0,
  completedVerifications: 0,
  underReview: 0,
  inVerification: 0,
  rejected: 0,
  byVerdict: {
    SUPPORTED: 0,
    CONTRADICTED: 0,
    PARTIALLY_SUPPORTED: 0,
    MISLEADING_CONTEXT: 0,
    INSUFFICIENT_EVIDENCE: 0,
  },
};

async function computeStats(where: Record<string, unknown>) {
  const claims = await prisma.claim.findMany({
    where,
    select: { status: true, verdictId: true },
  });

  const byVerdict = { ...EMPTY_STATS.byVerdict };
  let completedVerifications = 0;
  let underReview = 0;
  let inVerification = 0;
  let rejected = 0;

  for (const c of claims) {
    if (c.status === "COMPLETED") completedVerifications++;
    else if (c.status === "UNDER_REVIEW") underReview++;
    else if (c.status === "IN_VERIFICATION") inVerification++;
    else if (c.status === "REJECTED") rejected++;

    if (c.verdictId && c.verdictId in byVerdict) {
      byVerdict[c.verdictId as keyof typeof byVerdict]++;
    }
  }

  return {
    totalClaims: claims.length,
    completedVerifications,
    underReview,
    inVerification,
    rejected,
    byVerdict,
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    const { searchParams } = new URL(req.url);
    const scope =
      searchParams.get("scope") ||
      (searchParams.get("mine") === "true" ? "user" : "platform");

    let stats;
    if (scope === "user" || scope === "mine") {
      stats = user ? await computeStats({ submittedBy: user.id }) : { ...EMPTY_STATS };
    } else {
      const publicWhere =
        user && (user.role === "admin" || user.role === "reviewer")
          ? {}
          : user
          ? { OR: [{ isPublic: true }, { submittedBy: user.id }] }
          : { isPublic: true };
      stats = await computeStats(publicWhere);
    }

    const userStats = user ? await computeStats({ submittedBy: user.id }) : null;

    return NextResponse.json({
      success: true,
      data: {
        stats,
        userStats,
      },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App GET /api/claims/stats Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve claim stats." },
      { status: 500 }
    );
  }
}
