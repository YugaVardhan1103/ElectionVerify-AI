import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getAuthenticatedUser,
  formatClaimForClient,
  isValidObjectId,
  runAndPersistAiVerification,
} from "@/lib/claim-server";

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    const { searchParams } = new URL(req.url);

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "10", 10)));
    const skip = (page - 1) * limit;

    const searchTerm = (searchParams.get("searchTerm") || "").trim();
    const status = searchParams.get("status");
    const verdictId = searchParams.get("verdictId");
    const language = searchParams.get("language");
    const mine = searchParams.get("mine") === "true" || searchParams.get("scope") === "user";
    const submittedByParam = searchParams.get("submittedBy");

    const where: any = {};
    const andConditions: any[] = [];

    if (searchTerm) {
      andConditions.push({
        OR: [
          { title: { contains: searchTerm, mode: "insensitive" } },
          { claimText: { contains: searchTerm, mode: "insensitive" } },
        ],
      });
    }

    if (status && status !== "ALL") {
      where.status = status.toUpperCase();
    }

    if (verdictId && verdictId !== "ALL") {
      where.verdictId = verdictId.toUpperCase();
    }

    if (language && language !== "ALL") {
      where.language = language;
    }

    if (mine) {
      if (!user) {
        return NextResponse.json({
          success: true,
          data: {
            claims: [],
            pagination: {
              total: 0,
              page,
              limit,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }
      andConditions.push({ submittedBy: user.id });
    } else if (user && (user.role === "admin" || user.role === "reviewer")) {
      if (submittedByParam && isValidObjectId(submittedByParam)) {
        andConditions.push({ submittedBy: submittedByParam });
      }
    } else if (user) {
      andConditions.push({
        OR: [{ isPublic: true }, { submittedBy: user.id }],
      });
    } else {
      andConditions.push({ isPublic: true });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [rawClaims, total] = await Promise.all([
      prisma.claim.findMany({
        where,
        include: { verificationReport: true },
        orderBy: { submittedDate: "desc" },
        skip,
        take: limit,
      }),
      prisma.claim.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        claims: rawClaims.map(formatClaimForClient),
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
        },
      },
    });
  } catch (error: unknown) {
    console.error("[NextJS-App GET /api/claims Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve claims." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));
    const {
      claimText,
      sourceUrl = "",
      language = "English",
      context = "",
      categoryTags = [],
      imageProofs = [],
      autoVerify = true,
    } = body;

    if (!claimText || typeof claimText !== "string" || claimText.trim().length < 5) {
      return NextResponse.json(
        { success: false, error: "Claim text must be at least 5 characters." },
        { status: 400 }
      );
    }

    const trimmed = claimText.trim();
    const title = trimmed.length > 70 ? `${trimmed.slice(0, 67)}...` : trimmed;
    const defaultTags =
      Array.isArray(categoryTags) && categoryTags.length > 0
        ? categoryTags
        : ["General Election"];

    const isPublic =
      body.isPublic === true &&
      Boolean(user && (user.role === "admin" || user.role === "reviewer"));

    const sanitizedProofs = Array.isArray(imageProofs)
      ? imageProofs.slice(0, 5).map((img: any) => ({
          url: img.url || img.secureUrl || img.secure_url || "",
          secureUrl: img.secureUrl || img.secure_url || img.url || "",
          publicId: img.publicId || img.public_id || "",
          format: img.format || "",
          width: Number(img.width || 0),
          height: Number(img.height || 0),
          bytes: Number(img.bytes || 0),
          originalName: img.originalName || img.original_name || "",
          uploadedBy: user?.id || null,
          createdAt: img.createdAt ? new Date(img.createdAt) : new Date(),
        }))
      : [];

    const createdClaim = await prisma.claim.create({
      data: {
        title,
        claimText: trimmed,
        sourceUrl: typeof sourceUrl === "string" ? sourceUrl.trim() : "",
        language: typeof language === "string" ? language : "English",
        context: typeof context === "string" ? context.trim() : "",
        submittedBy: user?.id || null,
        isPublic,
        status: "UNDER_REVIEW",
        verdictId: null,
        reviewStatus: "AWAITING_REVIEW",
        categoryTags: defaultTags,
        imageProofs: sanitizedProofs,
      },
    });

    let verificationResult: { claim: any; report: any } | null = null;
    if (autoVerify !== false) {
      try {
        verificationResult = await runAndPersistAiVerification(
          createdClaim,
          req.headers.get("Authorization")
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Deferred";
        console.warn(
          `[NextJS-App Verification Notice] Deferred for claim ${createdClaim.id}:`,
          msg
        );
      }
    }

    const responseClaim = verificationResult
      ? verificationResult.claim
      : formatClaimForClient(createdClaim);

    return NextResponse.json(
      {
        success: true,
        message: verificationResult
          ? "Claim submitted and verified successfully."
          : "Claim submitted successfully. Verification is in progress.",
        data: {
          claim: responseClaim,
          report: verificationResult ? verificationResult.report : null,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("[NextJS-App POST /api/claims Error]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit claim." },
      { status: 500 }
    );
  }
}
