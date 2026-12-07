import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/claim-server";

export async function PATCH(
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

    const body = await req.json().catch(() => ({}));
    const { accountStatus } = body;
    if (!accountStatus || !["Active", "Suspended"].includes(accountStatus)) {
      return NextResponse.json(
        { success: false, error: "Invalid accountStatus. Must be 'Active' or 'Suspended'." },
        { status: 400 }
      );
    }

    if (authUser.id === cleanId && accountStatus === "Suspended") {
      return NextResponse.json(
        { success: false, error: "You cannot block your own administrator account." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: cleanId },
      data: { accountStatus },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
        avatarUrl: true,
        authProvider: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      message:
        accountStatus === "Suspended" ? "User account blocked." : "User account unblocked.",
      data: { user: updated },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App PATCH /api/users/[id]/status Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update user status." },
      { status: 500 }
    );
  }
}
