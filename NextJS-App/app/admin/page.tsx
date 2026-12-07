"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import StatusBadge from "@/components/StatusBadge";
import { claimsApi, adminApi } from "@/lib/api";
import { VERDICTS, getVerdictById } from "@/constants/verdicts";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { ClaimItem, ClaimStats, UserProfile } from "@/types";

interface AdvisoryItem {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "urgent";
  createdByName?: string;
  createdAt?: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<"claims" | "users" | "advisories">("claims");
  const [stats, setStats] = useState<ClaimStats | null>(null);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [advisories, setAdvisories] = useState<AdvisoryItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [reviewFilter, setReviewFilter] = useState<"ALL" | "AWAITING_REVIEW" | "REVIEWED">("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  // Human review form state
  const [reviewingClaimId, setReviewingClaimId] = useState<string | null>(null);
  const [reviewDecision, setReviewDecision] = useState<
    "APPROVED" | "REVISED" | "REQUIRES_FURTHER_INVESTIGATION"
  >("APPROVED");
  const [reviewVerdictId, setReviewVerdictId] = useState("SUPPORTED");
  const [reviewNotes, setReviewNotes] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Advisory form state
  const [advisoryTitle, setAdvisoryTitle] = useState("");
  const [advisoryMessage, setAdvisoryMessage] = useState("");
  const [advisorySeverity, setAdvisorySeverity] = useState<"info" | "warning" | "urgent">("info");
  const [isSendingAdvisory, setIsSendingAdvisory] = useState(false);

  useEffect(() => {
    if (!authLoading) {
      if (!isAuthenticated) {
        router.replace("/login");
      } else if (user?.role !== "admin") {
        router.replace("/dashboard");
      }
    }
  }, [authLoading, isAuthenticated, user, router]);

  const loadData = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "admin") return;
    setIsLoading(true);
    setActionError("");
    try {
      const [statsRes, claimsRes, usersRes, advisoriesRes] = await Promise.all([
        claimsApi.getClaimStats({ scope: "platform" }),
        claimsApi.getClaims({ limit: 50, searchTerm }),
        adminApi.listUsers(1, 50),
        adminApi.listAdvisories(),
      ]);
      setStats(statsRes);
      setClaims(claimsRes.claims || []);
      if (usersRes.success && usersRes.data?.users) {
        setUsers(usersRes.data.users);
      }
      if (advisoriesRes.success && advisoriesRes.data?.advisories) {
        setAdvisories(advisoriesRes.data.advisories);
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to load admin data.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user, searchTerm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTogglePublic = async (claim: ClaimItem) => {
    setActionMessage("");
    setActionError("");
    const claimId = claim.id || claim._id || "";
    const res = await claimsApi.updateClaim(claimId, { isPublic: !claim.isPublic });
    if (res.success) {
      setActionMessage(`Claim visibility updated to ${!claim.isPublic ? "Public" : "Private"}.`);
      loadData();
    } else {
      setActionError(res.error || "Failed to update claim visibility.");
    }
  };

  const handleDeleteClaim = async (claimId: string) => {
    setActionMessage("");
    setActionError("");
    const res = await claimsApi.deleteClaim(claimId);
    if (res.success) {
      setActionMessage("Claim deleted permanently.");
      loadData();
    } else {
      setActionError(res.error || "Failed to delete claim.");
    }
  };

  const openReviewPanel = (claim: ClaimItem) => {
    const claimId = claim.id || claim._id || "";
    if (reviewingClaimId === claimId) {
      setReviewingClaimId(null);
      return;
    }
    setReviewingClaimId(claimId);
    const existingDecision = claim.verificationReport?.humanReview?.decision as
      | "APPROVED"
      | "REVISED"
      | "REQUIRES_FURTHER_INVESTIGATION"
      | undefined;
    setReviewDecision(existingDecision || "APPROVED");
    setReviewVerdictId(claim.verdictId || "SUPPORTED");
    setReviewNotes(claim.verificationReport?.humanReview?.notes || "");
  };

  const handleSubmitHumanReview = async (e: React.FormEvent, claimId: string) => {
    e.preventDefault();
    setActionMessage("");
    setActionError("");
    setIsSubmittingReview(true);
    try {
      const res = await claimsApi.submitHumanReview({
        claimId,
        decision: reviewDecision,
        verdictId: reviewDecision === "REVISED" ? reviewVerdictId : undefined,
        notes: reviewNotes.trim(),
      });
      if (res.success) {
        setActionMessage("Human verification review saved and user report updated.");
        setReviewingClaimId(null);
        setReviewNotes("");
        loadData();
      } else {
        setActionError(res.error || "Failed to submit human review.");
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: "user" | "reviewer" | "admin") => {
    setActionMessage("");
    setActionError("");
    const res = await adminApi.updateUserRole(userId, newRole);
    if (res.success) {
      setActionMessage(`User role updated to ${newRole}.`);
      loadData();
    } else {
      setActionError(res.error || "Failed to update user role.");
    }
  };

  const handleToggleUserStatus = async (targetUser: UserProfile) => {
    setActionMessage("");
    setActionError("");
    const uid = targetUser.id || "";
    const nextStatus = targetUser.accountStatus === "Suspended" ? "Active" : "Suspended";
    const res = await adminApi.updateUserStatus(uid, nextStatus);
    if (res.success) {
      setActionMessage(
        nextStatus === "Suspended"
          ? `User ${targetUser.email} has been blocked.`
          : `User ${targetUser.email} has been unblocked.`
      );
      loadData();
    } else {
      setActionError(res.error || "Failed to update user status.");
    }
  };

  const handleDeleteUser = async (targetUser: UserProfile) => {
    setActionMessage("");
    setActionError("");
    const uid = targetUser.id || "";
    const res = await adminApi.deleteUser(uid);
    if (res.success) {
      setActionMessage(`User ${targetUser.email} deleted permanently.`);
      loadData();
    } else {
      setActionError(res.error || "Failed to delete user.");
    }
  };

  const handleCreateAdvisory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advisoryTitle.trim() || !advisoryMessage.trim()) {
      setActionError("Advisory title and message are required.");
      return;
    }
    setActionMessage("");
    setActionError("");
    setIsSendingAdvisory(true);
    try {
      const res = await adminApi.createAdvisory({
        title: advisoryTitle.trim(),
        message: advisoryMessage.trim(),
        severity: advisorySeverity,
      });
      if (res.success) {
        setActionMessage("Advisory sent to all users.");
        setAdvisoryTitle("");
        setAdvisoryMessage("");
        setAdvisorySeverity("info");
        loadData();
      } else {
        setActionError(res.error || "Failed to send advisory.");
      }
    } finally {
      setIsSendingAdvisory(false);
    }
  };

  const handleDeleteAdvisory = async (advisoryId: string) => {
    setActionMessage("");
    setActionError("");
    const res = await adminApi.deleteAdvisory(advisoryId);
    if (res.success) {
      setActionMessage("Advisory deleted.");
      loadData();
    } else {
      setActionError(res.error || "Failed to delete advisory.");
    }
  };

  if (authLoading || !isAuthenticated || user?.role !== "admin") {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
      </main>
    );
  }

  const awaitingReviewCount = claims.filter(
    (c) => !c.verificationReport?.humanReview?.isReviewed
  ).length;

  const filteredClaims = claims.filter((claim) => {
    const isReviewed = Boolean(claim.verificationReport?.humanReview?.isReviewed);
    if (reviewFilter === "AWAITING_REVIEW") return !isReviewed;
    if (reviewFilter === "REVIEWED") return isReviewed;
    return true;
  });

  return (
    <main className="min-h-screen bg-background px-6 py-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex rounded-full bg-brand-100 px-3 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
              ADMINISTRATION
            </span>
            <h1 className="mt-2 text-3xl font-bold text-text-primary">
              {t("admin.dashboardTitle")}
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              {t("admin.dashboardSubtitle")}
            </p>
          </div>
          <Button variant="secondary" onClick={loadData}>
            Refresh Data
          </Button>
        </div>

        {actionMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            {actionMessage}
          </div>
        )}
        {actionError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-danger dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            {actionError}
          </div>
        )}

        {/* Overview Metrics */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-medium text-text-secondary">Registered Users</p>
            <h2 className="mt-2 text-3xl font-bold text-text-primary">{users.length}</h2>
          </Card>
          <Card>
            <p className="text-xs font-medium text-text-secondary">Total Claims</p>
            <h2 className="mt-2 text-3xl font-bold text-text-primary">{stats?.totalClaims ?? 0}</h2>
          </Card>
          <Card>
            <p className="text-xs font-medium text-text-secondary">Awaiting Human Review</p>
            <h2 className="mt-2 text-3xl font-bold text-amber-600 dark:text-amber-400">
              {awaitingReviewCount}
            </h2>
          </Card>
          <Card>
            <p className="text-xs font-medium text-text-secondary">Active Advisories</p>
            <h2 className="mt-2 text-3xl font-bold text-brand-600 dark:text-brand-400">
              {advisories.length}
            </h2>
          </Card>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("claims")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "claims"
                ? "bg-brand-600 text-white"
                : "border border-border bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            Submitted Claims &amp; Human Review ({claims.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "users"
                ? "bg-brand-600 text-white"
                : "border border-border bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            Users &amp; Access ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("advisories")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "advisories"
                ? "bg-brand-600 text-white"
                : "border border-border bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            Advisories &amp; Notifications ({advisories.length})
          </button>
        </div>

        {isLoading ? (
          <div className="flex py-12 justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          </div>
        ) : activeTab === "claims" ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                placeholder="Search claims by title or statement..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full max-w-md rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-primary outline-none focus:border-brand-600"
              />
              <div className="flex items-center gap-2">
                {(["ALL", "AWAITING_REVIEW", "REVIEWED"] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setReviewFilter(filterKey)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      reviewFilter === filterKey
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                        : "border border-border bg-surface text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {filterKey === "ALL"
                      ? "All Claims"
                      : filterKey === "AWAITING_REVIEW"
                      ? "Awaiting Review"
                      : "Human Reviewed"}
                  </button>
                ))}
              </div>
            </div>

            {filteredClaims.length === 0 ? (
              <Card>
                <p className="text-sm text-text-secondary">
                  No claims match the current filter.
                </p>
              </Card>
            ) : (
              filteredClaims.map((claim) => {
                const claimId = claim.id || claim._id || "";
                const verdict = claim.verdictId ? getVerdictById(claim.verdictId) : null;
                const humanReview = claim.verificationReport?.humanReview;
                const isReviewed = Boolean(humanReview?.isReviewed);
                const isPanelOpen = reviewingClaimId === claimId;

                return (
                  <Card key={claimId}>
                    <div className="space-y-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={claim.status} />
                            {verdict && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${verdict.badgeClass}`}
                              >
                                {verdict.shortLabel}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                isReviewed
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              }`}
                            >
                              {isReviewed
                                ? `Human Verified: ${humanReview?.decision}`
                                : "Awaiting Human Review"}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                claim.isPublic
                                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {claim.isPublic ? "Public Registry" : "Private Submission"}
                            </span>
                          </div>
                          <h3 className="font-bold text-text-primary">{claim.title}</h3>
                          <p className="text-xs text-text-secondary line-clamp-2">
                            {claim.claimText}
                          </p>
                          {isReviewed && humanReview?.notes && (
                            <p className="text-xs text-emerald-700 dark:text-emerald-300">
                              Reviewer Note: {humanReview.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openReviewPanel(claim)}
                            className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                          >
                            {isPanelOpen
                              ? "Close Review"
                              : isReviewed
                              ? "Update Human Review"
                              : "Give Human Review"}
                          </button>
                          <Link
                            href={`/verification-result/${claimId}`}
                            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-brand-600 hover:border-brand-500 dark:text-brand-400"
                          >
                            View Report
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleTogglePublic(claim)}
                            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary hover:border-brand-500"
                          >
                            {claim.isPublic ? "Make Private" : "Publish"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClaim(claimId)}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-red-100 dark:border-rose-900/50 dark:bg-rose-950/40"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {isPanelOpen && (
                        <form
                          onSubmit={(e) => handleSubmitHumanReview(e, claimId)}
                          className="rounded-xl border border-brand-200 bg-slate-50 p-4 space-y-3 dark:border-brand-900/50 dark:bg-slate-900/40"
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-xs font-semibold text-text-secondary mb-1">
                                Verification Decision
                              </label>
                              <select
                                value={reviewDecision}
                                onChange={(e) =>
                                  setReviewDecision(
                                    e.target.value as
                                      | "APPROVED"
                                      | "REVISED"
                                      | "REQUIRES_FURTHER_INVESTIGATION"
                                  )
                                }
                                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-brand-600"
                              >
                                <option value="APPROVED">Approve Automated Verdict</option>
                                <option value="REVISED">Revise Verdict</option>
                                <option value="REQUIRES_FURTHER_INVESTIGATION">
                                  Requires Further Investigation
                                </option>
                              </select>
                            </div>

                            {reviewDecision === "REVISED" && (
                              <div>
                                <label className="block text-xs font-semibold text-text-secondary mb-1">
                                  Revised Verdict
                                </label>
                                <select
                                  value={reviewVerdictId}
                                  onChange={(e) => setReviewVerdictId(e.target.value)}
                                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-primary outline-none focus:border-brand-600"
                                >
                                  {Object.values(VERDICTS).map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-text-secondary mb-1">
                              Human Verification Notes (displayed in user report)
                            </label>
                            <textarea
                              rows={3}
                              value={reviewNotes}
                              onChange={(e) => setReviewNotes(e.target.value)}
                              placeholder="Explain your verification findings, source checks, or decision rationale..."
                              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary outline-none focus:border-brand-600"
                            />
                          </div>

                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => setReviewingClaimId(null)}
                            >
                              Cancel
                            </Button>
                            <Button type="submit" disabled={isSubmittingReview}>
                              {isSubmittingReview ? "Saving..." : "Save Human Review"}
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        ) : activeTab === "users" ? (
          <div className="space-y-3">
            {users.map((u) => {
              const uid = u.id || "";
              const isSelf = user?.id && uid === user.id;
              const isSuspended = u.accountStatus === "Suspended";
              return (
                <Card key={uid}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-text-primary">{u.name}</p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isSuspended
                              ? "bg-red-100 text-red-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {isSuspended ? "Blocked" : "Active"}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-secondary">{u.email}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-text-secondary">Role:</span>
                        <select
                          value={u.role || "user"}
                          onChange={(e) =>
                            handleRoleChange(uid, e.target.value as "user" | "reviewer" | "admin")
                          }
                          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary outline-none focus:border-brand-600"
                        >
                          <option value="user">user</option>
                          <option value="reviewer">reviewer</option>
                          <option value="admin">admin</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(isSelf)}
                        onClick={() => handleToggleUserStatus(u)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                          isSuspended
                            ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                        }`}
                      >
                        {isSuspended ? "Unblock" : "Block"}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(isSelf)}
                        onClick={() => handleDeleteUser(u)}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-red-100 disabled:opacity-40 dark:border-rose-900/50 dark:bg-rose-950/40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="space-y-6">
            <Card>
              <h2 className="text-base font-bold text-text-primary mb-3">
                Send Advisory / Notification to All Users
              </h2>
              <form onSubmit={handleCreateAdvisory} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      Advisory Title
                    </label>
                    <input
                      type="text"
                      value={advisoryTitle}
                      onChange={(e) => setAdvisoryTitle(e.target.value)}
                      placeholder="e.g., Official Election Polling Verification Notice"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      Severity
                    </label>
                    <select
                      value={advisorySeverity}
                      onChange={(e) =>
                        setAdvisorySeverity(e.target.value as "info" | "warning" | "urgent")
                      }
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-text-primary outline-none focus:border-brand-600"
                    >
                      <option value="info">Info</option>
                      <option value="warning">Warning</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Message
                  </label>
                  <textarea
                    rows={3}
                    value={advisoryMessage}
                    onChange={(e) => setAdvisoryMessage(e.target.value)}
                    placeholder="Write the advisory or notification message for all users..."
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-600"
                    required
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" disabled={isSendingAdvisory}>
                    {isSendingAdvisory ? "Sending..." : "Send Advisory to All Users"}
                  </Button>
                </div>
              </form>
            </Card>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-text-primary">
                Published Advisories ({advisories.length})
              </h3>
              {advisories.length === 0 ? (
                <Card>
                  <p className="text-sm text-text-secondary">
                    No advisories have been sent yet.
                  </p>
                </Card>
              ) : (
                advisories.map((adv) => {
                  const severityBadge =
                    adv.severity === "urgent"
                      ? "bg-red-100 text-red-700 dark:bg-rose-950/60 dark:text-rose-300"
                      : adv.severity === "warning"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300";

                  return (
                    <Card key={adv.id}>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${severityBadge}`}
                            >
                              {adv.severity || "info"}
                            </span>
                            <span className="text-xs text-text-secondary">
                              By {adv.createdByName || "Administrator"}
                            </span>
                          </div>
                          <h4 className="font-bold text-text-primary">{adv.title}</h4>
                          <p className="text-xs text-text-secondary whitespace-pre-line">
                            {adv.message}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdvisory(adv.id)}
                          className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-danger hover:bg-red-100 dark:border-rose-900/50 dark:bg-rose-950/40"
                        >
                          Delete
                        </button>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
