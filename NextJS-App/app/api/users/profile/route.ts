import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/claim-server";

function formatProfile(user: any) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || "user",
    accountStatus: user.accountStatus || "Active",
    avatarUrl: user.avatarUrl || null,
    authProvider: user.authProvider || "local",
    joinedDate: user.createdAt
      ? new Date(user.createdAt).toISOString()
      : new Date().toISOString(),
    preferences: {
      preferredLanguage: user.preferences?.preferredLanguage || "English",
      theme: user.preferences?.theme || "System",
      notifications: {
        emailNotifications: user.preferences?.notifications?.emailNotifications ?? true,
        resultNotifications: user.preferences?.notifications?.resultNotifications ?? true,
        announcementNotifications:
          user.preferences?.notifications?.announcementNotifications ?? false,
      },
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: authUser.id } });
    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { profile: formatProfile(user) },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App GET /api/users/profile Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve profile." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { name, email, avatarUrl } = body;

    const updateData: Record<string, unknown> = {};
    if (typeof name === "string" && name.trim()) {
      updateData.name = name.trim();
    }
    if (typeof email === "string" && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail !== authUser.email.toLowerCase()) {
        const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
        if (existing && existing.id !== authUser.id) {
          return NextResponse.json(
            { success: false, error: "This email address is already in use." },
            { status: 409 }
          );
        }
        updateData.email = cleanEmail;
      }
    }
    if (avatarUrl !== undefined) {
      updateData.avatarUrl =
        typeof avatarUrl === "string" && avatarUrl.trim()
          ? avatarUrl.trim()
          : null;
    }

    const updated = await prisma.user.update({
      where: { id: authUser.id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
      data: { profile: formatProfile(updated) },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App PUT /api/users/profile Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
