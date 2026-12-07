"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { claimsApi, adminApi } from "@/lib/api";
import { getVerdictById } from "@/constants/verdicts";
import { useAuth } from "@/context/AuthContext";
import { ClaimItem } from "@/types";

interface NotificationItem {
  id: string;
  claimId?: string;
  isAdvisory?: boolean;
  type: "completed" | "review" | "pending" | "urgent";
  title: string;
  message: string;
  timestamp: string;
}

function getReadStorageKey(userId?: string | null) {
  return `electionverify_read_notifications_${userId || "guest"}`;
}

function getStoredReadIds(userId?: string | null): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getReadStorageKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredReadIds(userId: string | null | undefined, ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getReadStorageKey(userId), JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

function formatRelativeTime(isoString?: string) {
  if (!isoString) return "Recently";
  const time = Date.parse(isoString);
  if (Number.isNaN(time)) return "Recently";
  const diffMs = Date.now() - time;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

interface AdvisoryPayload {
  id: string;
  title: string;
  message: string;
  severity?: "info" | "warning" | "urgent";
  createdAt?: string;
}

function buildAdvisoryNotifications(advisories: AdvisoryPayload[]): NotificationItem[] {
  return (advisories || []).map((adv) => {
    const severity = adv.severity || "info";
    return {
      id: `advisory-${adv.id}`,
      isAdvisory: true,
      type: severity === "urgent" ? "urgent" : severity === "warning" ? "pending" : "review",
      title: `Official Advisory: ${adv.title}`,
      message: adv.message,
      timestamp: adv.createdAt || new Date().toISOString(),
    };
  });
}

function buildNotifications(claims: ClaimItem[], advisories: AdvisoryPayload[] = []): NotificationItem[] {
  const claimItems: NotificationItem[] = (claims || []).map((claim) => {
    const claimId = claim.id || claim._id || "";
    const isReviewed = claim.verificationReport?.humanReview?.isReviewed;
    const verdict = claim.verdictId ? getVerdictById(claim.verdictId) : null;

    let type: NotificationItem["type"] = "pending";
    let title = "Claim Queued for Review";
    const message = claim.title || claim.claimText || "Your claim has been logged.";
    let timestamp = claim.submittedDate;

    if (isReviewed) {
      type = "review";
      title = `Human Review: ${claim.verificationReport?.humanReview?.decision || "Updated"}`;
      timestamp = claim.verificationReport?.humanReview?.reviewedAt || claim.submittedDate;
    } else if (claim.status === "COMPLETED") {
      type = "completed";
      title = verdict
        ? `Verification Complete: ${verdict.shortLabel}`
        : "Verification Complete";
    } else if (claim.status === "IN_VERIFICATION") {
      type = "pending";
      title = "Automated Verification in Progress";
    }

    return {
      id: `${claimId}-${claim.status}-${claim.verdictId || "none"}-${isReviewed ? "rev" : "ai"}`,
      claimId,
      type,
      title,
      message,
      timestamp,
    };
  });

  const advisoryItems = buildAdvisoryNotifications(advisories);
  return [...advisoryItems, ...claimItems].sort((a, b) => {
    const ta = Date.parse(a.timestamp || "") || 0;
    const tb = Date.parse(b.timestamp || "") || 0;
    return tb - ta;
  });
}

export function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const userId = user?.id || user?.email;

  useEffect(() => {
    setReadIds(getStoredReadIds(userId));
  }, [userId]);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoading(true);
    try {
      const [res, advRes] = await Promise.all([
        claimsApi.getClaims({ mine: true, limit: 8 }),
        adminApi.listAdvisories().catch(() => ({ success: false, data: { advisories: [] } })),
      ]);
      const advisories = advRes?.success ? advRes.data?.advisories || [] : [];
      setNotifications(buildNotifications(res.claims || [], advisories));
    } catch {
      // Fail silently in navbar
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (!isAuthenticated) return null;

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  const handleToggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      fetchNotifications();
    }
  };

  const handleMarkAllRead = () => {
    const allIds = notifications.map((n) => n.id);
    const merged = Array.from(new Set([...readIds, ...allIds]));
    setReadIds(merged);
    saveStoredReadIds(userId, merged);
  };

  const handleItemClick = (item: NotificationItem) => {
    if (!readIds.includes(item.id)) {
      const updated = [...readIds, item.id];
      setReadIds(updated);
      saveStoredReadIds(userId, updated);
    }
    setIsOpen(false);
    if (!item.isAdvisory && item.claimId) {
      router.push(`/verification-result/${item.claimId}`);
    }
  };

  const getDotClass = (type: NotificationItem["type"]) => {
    if (type === "urgent") return "bg-rose-500";
    if (type === "completed") return "bg-emerald-500";
    if (type === "review") return "bg-brand-500";
    return "bg-amber-500";
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        title="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary transition-colors hover:bg-slate-100 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"
      >
        <svg
          className="h-5 w-5"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-surface shadow-lg z-50"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-text-primary">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={fetchNotifications}
                disabled={isLoading}
                aria-label="Refresh notifications"
                title="Refresh"
                className="rounded p-1 text-text-secondary hover:bg-slate-100 hover:text-text-primary dark:hover:bg-slate-800"
              >
                <svg
                  className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {isLoading && notifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-text-secondary">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-text-secondary">
                No notifications yet. Submit a claim to track verification updates.
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !readIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      isUnread ? "bg-brand-50/30 dark:bg-brand-950/20" : ""
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getDotClass(item.type)}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-text-primary">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-text-secondary">
                          {formatRelativeTime(item.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">
                        {item.message}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-border bg-slate-50/60 px-4 py-2 text-center dark:bg-slate-800/40">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push("/verification-history");
              }}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
            >
              View Verification History &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
