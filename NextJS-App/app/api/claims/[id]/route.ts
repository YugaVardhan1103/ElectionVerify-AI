import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getAuthenticatedUser,
  formatClaimForClient,
  isValidObjectId,
} from "@/lib/claim-server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!isValidObjectId(cleanId)) {
      return NextResponse.json(
        { success: false, error: "Claim not found." },
        { status: 404 }
      );
    }

    const user = await getAuthenticatedUser(req);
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

    const isPublic = claim.isPublic === true;
    const isPrivileged =
      Boolean(user && (user.role === "admin" || user.role === "reviewer"));
    const isOwner = Boolean(user && claim.submittedBy && claim.submittedBy === user.id);
    const isUnclaimed = !claim.submittedBy;

    if (!isPublic && !isPrivileged && !isOwner && !isUnclaimed) {
      return NextResponse.json(
        { success: false, error: "Claim not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { claim: formatClaimForClient(claim) },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App GET /api/claims/[id] Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve claim." },
      { status: 500 }
    );
  }
}

export async function PUT(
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
        { success: false, error: "Invalid claim identifier." },
        { status: 400 }
      );
    }

    const claim = await prisma.claim.findUnique({ where: { id: cleanId } });
    if (!claim) {
      return NextResponse.json(
        { success: false, error: "Claim not found." },
        { status: 404 }
      );
    }

    const isAdmin = user.role === "admin";
    const isOwner = claim.submittedBy === user.id;
    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: "You are not authorized to modify this claim." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const updateData: any = {};
    for (const key of ["title", "claimText", "sourceUrl", "context", "categoryTags", "language"]) {
      if (body[key] !== undefined) {
        updateData[key] = body[key];
      }
    }
    if (isAdmin && body.isPublic !== undefined) {
      updateData.isPublic = Boolean(body.isPublic);
    }

    const updated = await prisma.claim.update({
      where: { id: cleanId },
      data: updateData,
      include: { verificationReport: true },
    });

    return NextResponse.json({
      success: true,
      message: "Claim updated successfully.",
      data: { claim: formatClaimForClient(updated) },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App PUT /api/claims/[id] Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update claim." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
        { success: false, error: "Invalid claim identifier." },
        { status: 400 }
      );
    }

    const claim = await prisma.claim.findUnique({ where: { id: cleanId } });
    if (!claim) {
      return NextResponse.json(
        { success: false, error: "Claim not found." },
        { status: 404 }
      );
    }

    const isAdmin = user.role === "admin";
    const isOwner = claim.submittedBy === user.id;
    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: "You are not authorized to delete this claim." },
        { status: 403 }
      );
    }

    await prisma.claim.delete({ where: { id: cleanId } });
    return NextResponse.json({
      success: true,
      message: "Claim deleted successfully.",
    });
  } catch (error: unknown) {
    console.error("[NextJS-App DELETE /api/claims/[id] Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete claim." },
      { status: 500 }
    );
  }
}
