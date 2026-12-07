"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Card from "@/components/Card";
import Button from "@/components/Button";
import StatusBadge from "@/components/StatusBadge";
import { claimsApi, adminApi } from "@/lib/api";
import { getVerdictById } from "@/constants/verdicts";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { ClaimItem, ClaimStats, UserProfile } from "@/types";

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<"claims" | "users">("claims");
  const [stats, setStats] = useState<ClaimStats | null>(null);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!authLoading) {
      if (!isAuthenticated) {
        router.replace("/admin/login");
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
      const [statsRes, claimsRes, usersRes] = await Promise.all([
        claimsApi.getClaimStats({ scope: "platform" }),
        claimsApi.getClaims({ limit: 50, searchTerm }),
        adminApi.listUsers(1, 50),
      ]);
      setStats(statsRes);
      setClaims(claimsRes.claims || []);
      if (usersRes.success && usersRes.data?.users) {
        setUsers(usersRes.data.users);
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

  if (authLoading || !isAuthenticated || user?.role !== "admin") {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
      </main>
    );
  }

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
            <p className="text-xs font-medium text-text-secondary">Completed Reports</p>
            <h2 className="mt-2 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {stats?.completedVerifications ?? 0}
            </h2>
          </Card>
          <Card>
            <p className="text-xs font-medium text-text-secondary">Under Review</p>
            <h2 className="mt-2 text-3xl font-bold text-amber-600 dark:text-amber-400">
              {stats?.underReview ?? 0}
            </h2>
          </Card>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("claims")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "claims"
                ? "bg-brand-600 text-white"
                : "border border-border bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            Claims Moderation ({claims.length})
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
            Users &amp; Roles ({users.length})
          </button>
        </div>

        {isLoading ? (
          <div className="flex py-12 justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          </div>
        ) : activeTab === "claims" ? (
          <div className="space-y-4">
            <input
              type="text"
              placeholder="Search claims by title or statement..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full max-w-md rounded-lg border border-border bg-surface px-4 py-2 text-sm text-text-primary outline-none focus:border-brand-600"
            />
            {claims.map((claim) => {
              const claimId = claim.id || claim._id || "";
              const verdict = claim.verdictId ? getVerdictById(claim.verdictId) : null;
              return (
                <Card key={claimId}>
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={claim.status} />
                        {verdict && (
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${verdict.badgeClass}`}>
                            {verdict.shortLabel}
                          </span>
                        )}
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
                      <p className="text-xs text-text-secondary line-clamp-2">{claim.claimText}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        href={`/verification-result/${claimId}`}
                        className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-brand-600 hover:border-brand-500 dark:text-brand-400"
                      >
                        Review Report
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
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {users.map((u) => {
              const uid = u.id || "";
              return (
                <Card key={uid}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-text-primary">{u.name}</p>
                      <p className="text-xs text-text-secondary">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-3">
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
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
