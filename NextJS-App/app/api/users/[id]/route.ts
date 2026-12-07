import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/claim-server";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    const cleanId = (id || "").trim();
    if (!isValidObjectId(cleanId)) {
      return NextResponse.json(
        { success: false, error: "Invalid user identifier." },
        { status: 400 }
      );
    }

    if (authUser.id === cleanId) {
      return NextResponse.json(
        { success: false, error: "You cannot delete your own administrator account." },
        { status: 400 }
      );
    }

    await prisma.user.delete({ where: { id: cleanId } });
    return NextResponse.json({
      success: true,
      message: "User account deleted successfully.",
    });
  } catch (error: unknown) {
    console.error("[NextJS-App DELETE /api/users/[id] Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete user." },
      { status: 500 }
    );
  }
}
