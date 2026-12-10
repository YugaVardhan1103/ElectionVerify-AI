import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { sendPasswordResetEmail } from "@/lib/mailer";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = String(body?.email || "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/u.test(email)) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return NextResponse.json({
        success: true,
        message:
          "If an account is associated with this email address, password reset instructions have been sent.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const originHeader = request.headers.get("origin");
    const frontendBase = (
      process.env.FRONTEND_URL ||
      process.env.APP_URL ||
      originHeader ||
      request.nextUrl.origin ||
      "http://localhost:3000"
    )
      .trim()
      .replace(/\/+$/, "");

    const resetUrl = `${frontendBase}/reset-password?token=${rawToken}`;

    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });

    if (!mailResult.configured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Email delivery is not configured on the server yet (missing SMTP_USER / SMTP_PASS).",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "If an account is associated with this email address, password reset instructions have been sent. Please check your inbox.",
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to process password reset request.",
      },
      { status: 500 }
    );
  }
}
