import { NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import { verifyToken } from "@/lib/jwt";

export function isValidObjectId(id: string): boolean {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id.trim());
}

export async function getAuthenticatedUser(req: NextRequest) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload || !payload.id || !isValidObjectId(payload.id)) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      accountStatus: true,
    },
  });

  if (!user || user.accountStatus === "Suspended") {
    return null;
  }

  return user;
}

function resolveSharedBackendUrl(): string {
  const raw =
    (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "").trim() ||
    "http://localhost:5000/api";
  const trimmed = raw.replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

function extractDomain(url?: string | null): string {
  if (!url) return "Web";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Web";
  }
}

export function formatClaimForClient(claim: any) {
  if (!claim) return null;
  const imageProofs = Array.isArray(claim.imageProofs) ? claim.imageProofs : [];
  let report = claim.verificationReport || null;

  if (report) {
    const sources = Array.isArray(report.sources)
      ? report.sources.map((src: any) => ({
          ...src,
          domain: src.domain || extractDomain(src.url),
          domainClassification: src.domainClassification || src.domainTrust || undefined,
        }))
      : [];

    report = {
      ...report,
      sources,
      imageProofs,
    };
  }

  return {
    ...claim,
    imageProofs,
    verificationReport: report,
  };
}

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(val as string);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function runAndPersistAiVerification(
  claim: {
    id: string;
    claimText: string;
    context?: string | null;
    language?: string;
    imageProofs?: any[];
  },
  authHeader?: string | null
) {
  const backendBase = resolveSharedBackendUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(`${backendBase}/verification/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authHeader ? { Authorization: authHeader } : {}),
      },
      body: JSON.stringify({
        claimText: claim.claimText,
        context: claim.context || "",
        language: claim.language || "English",
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Verification engine returned status ${res.status}`);
    }

    const json = await res.json();
    const analysis = json?.data?.analysis;
    if (!analysis) {
      throw new Error("Verification engine returned empty analysis.");
    }

    const existingReport = await prisma.verificationReport.findUnique({
      where: { claimId: claim.id },
    });

    const isReviewed = Boolean(existingReport?.humanReview?.isReviewed);
    const finalVerdictId = isReviewed
      ? existingReport?.finalVerdictId || analysis.verdictId
      : analysis.verdictId;
    const reviewStatus = isReviewed
      ? existingReport?.reviewStatus || "AWAITING_REVIEW"
      : "AWAITING_REVIEW";

    const supportingEvidence = Array.isArray(analysis.supportingEvidence)
      ? analysis.supportingEvidence.map((ev: any) => ({
          title: ev.title || "Supporting Evidence",
          description: ev.description || "",
          sourceUrl: ev.sourceUrl || "",
          publisher: ev.publisher || "",
          publicationDate: toDateOrNull(ev.publicationDate),
          relevance: ev.relevance || "",
        }))
      : [];

    const contradictingEvidence = Array.isArray(analysis.contradictingEvidence)
      ? analysis.contradictingEvidence.map((ev: any) => ({
          title: ev.title || "Contradicting Evidence",
          description: ev.description || "",
          sourceUrl: ev.sourceUrl || "",
          publisher: ev.publisher || "",
          publicationDate: toDateOrNull(ev.publicationDate),
          relevance: ev.relevance || "",
        }))
      : [];

    const sources = Array.isArray(analysis.sources)
      ? analysis.sources.map((src: any) => ({
          url: src.url || "",
          title: src.title || null,
          publisher: src.publisher || null,
          publicationDate: toDateOrNull(src.publicationDate),
          retrievalDate: toDateOrNull(src.retrievalDate) || new Date(),
          snippet: src.snippet || null,
          domainTrust: src.domainClassification || src.domainTrust || null,
          reliabilityScore:
            typeof src.reliabilityScore === "number" ? src.reliabilityScore : null,
        }))
      : [];

    const meta = analysis.aiMetadata || {};
    const aiMetadata = {
      provider: meta.provider || "Gemini",
      model: meta.model || "gemini-2.5-flash",
      executionTimeMs: Number(meta.executionTimeMs || 0),
      promptTokens: Number(meta.tokenUsage?.prompt || meta.promptTokens || 0),
      completionTokens: Number(meta.tokenUsage?.completion || meta.completionTokens || 0),
      totalTokens: Number(meta.tokenUsage?.total || meta.totalTokens || 0),
      isConfigured: Boolean(meta.isConfigured),
      verificationDate: toDateOrNull(meta.verificationDate) || new Date(),
    };

    const report = await prisma.verificationReport.upsert({
      where: { claimId: claim.id },
      create: {
        claimId: claim.id,
        verdictId: finalVerdictId,
        originalAiVerdictId: analysis.verdictId,
        finalVerdictId,
        reviewStatus,
        summary: analysis.summary || "",
        assessment: analysis.assessment || "",
        evidenceAssessment: analysis.evidenceAssessment || "",
        supportingEvidence,
        contradictingEvidence,
        sources,
        aiMetadata,
      },
      update: {
        verdictId: finalVerdictId,
        originalAiVerdictId: analysis.verdictId,
        finalVerdictId,
        reviewStatus,
        summary: analysis.summary || "",
        assessment: analysis.assessment || "",
        evidenceAssessment: analysis.evidenceAssessment || "",
        supportingEvidence,
        contradictingEvidence,
        sources,
        aiMetadata,
      },
    });

    const updatedClaim = await prisma.claim.update({
      where: { id: claim.id },
      data: {
        status: analysis.status || "COMPLETED",
        verdictId: finalVerdictId,
        reviewStatus,
      },
      include: { verificationReport: true },
    });

    return {
      claim: formatClaimForClient(updatedClaim),
      report: formatClaimForClient(updatedClaim)?.verificationReport || report,
    };
  } finally {
    clearTimeout(timeout);
  }
}
