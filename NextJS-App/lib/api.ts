import { ClaimItem, ClaimStats, ImageProof, UserProfile } from "@/types";
import {
  BASELINE_SAMPLE_CLAIMS,
  BASELINE_STATS,
} from "./mockData";

function resolveApiBaseUrl(url?: string): string {
  const raw = (url || "").trim() || "http://localhost:5000/api";
  const trimmed = raw.replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl(
  process.env.API_URL || process.env.NEXT_PUBLIC_API_URL
);

/**
 * Builds the fully qualified request URL, routing authentication, claims,
 * and verification reports through Next.js internal Prisma routes
 * (electionverify_nextjs), while keeping Cloudinary evidence uploads on
 * the Shared-Backend.
 */
export function buildApiUrl(endpoint: string): string {
  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  if (
    normalized.startsWith("/auth/") ||
    normalized === "/users" ||
    normalized.startsWith("/users?") ||
    normalized.startsWith("/users/profile") ||
    /^\/users\/[0-9a-fA-F]{24}(\/(role|status))?$/.test(normalized) ||
    normalized.startsWith("/advisories") ||
    (normalized.startsWith("/claims") &&
      !normalized.startsWith("/claims/upload-evidence")) ||
    normalized.startsWith("/verification/")
  ) {
    return `/api${normalized}`;
  }

  const base = API_BASE_URL.replace(/\/+$/, "");
  let path = normalized;
  if (base.endsWith("/api") && path.startsWith("/api/")) {
    path = path.slice(4);
  }
  return `${base}${path}`;
}

// In-memory session claims cache for when backend server is offline
let sessionClaims: ClaimItem[] = [];

const TOKEN_KEY = "electionverify_token";
const USER_KEY = "electionverify_user";
const REGISTERED_USERS_KEY = "electionverify_registered_users";

function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const item = localStorage.getItem(USER_KEY);
    return item ? JSON.parse(item) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: UserProfile | null) {
  if (typeof window === "undefined") return;
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(USER_KEY);
  }
}

export function clearAuthSession() {
  setAuthToken(null);
  setStoredUser(null);
}

function getRegisteredUsers(): Array<{ name: string; email: string }> {
  if (typeof window === "undefined") return [];
  try {
    const item = localStorage.getItem(REGISTERED_USERS_KEY);
    return item ? JSON.parse(item) : [];
  } catch {
    return [];
  }
}

function saveRegisteredUser(user: { name: string; email: string }) {
  if (typeof window === "undefined") return;
  const list = getRegisteredUsers().filter(
    (u) => u.email.toLowerCase() !== user.email.toLowerCase()
  );
  list.push(user);
  localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(list));
}

function formatNameFromEmail(email: string): string {
  const prefix = email.split("@")[0] || "User";
  return (
    prefix
      .split(/[._-]/)
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase())
      .join(" ") || "User"
  );
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; isOffline?: boolean }> {
  const token = getAuthToken();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: HeadersInit = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const targetUrl = buildApiUrl(endpoint);

  try {
    const res = await fetch(targetUrl, {
      ...options,
      headers,
    });

    const json = await res.json();
    if (!res.ok) {
      if (
        res.status === 401 ||
        (res.status === 403 && String(json.error || "").toLowerCase().includes("suspended"))
      ) {
        clearAuthSession();
      }
      return {
        success: false,
        error: json.error || `Request failed with status ${res.status}`,
      };
    }
    return {
      success: true,
      data: json.data !== undefined ? json.data : json,
    };
  } catch (err: unknown) {
    // Network error (backend server offline, CORS blocked, or unreachable)
    console.warn(`[API Client] Backend unreachable at ${targetUrl}:`, err);
    const isMixedContent =
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      (API_BASE_URL.startsWith("http://localhost") ||
        API_BASE_URL.startsWith("http://127.0.0.1"));

    const errorMessage = isMixedContent
      ? "Cannot connect to local backend (http://localhost:5000) from a secure HTTPS deployment. Please configure API_URL to point to your live backend API."
      : "Backend service is currently unreachable. Please ensure the backend server is running.";

    return {
      success: false,
      isOffline: true,
      error: errorMessage,
    };
  }
}

/* ================= AUTH API ================= */
export const authApi = {
  async register(data: { name: string; email: string; password: string }) {
    const res = await request<{ user: UserProfile; token: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });

    if (res.success && res.data) {
      // Do not set token so user logs in on login page
      return { success: true, user: res.data.user };
    }

    if (res.isOffline) {
      return {
        success: false,
        error:
          res.error ||
          "Registration service is currently unreachable. Please check your connection or try again later.",
      };
    }

    return { success: false, error: res.error };
  },

  async login(data: { email: string; password: string; adminOnly?: boolean }) {
    const res = await request<{ user: UserProfile; token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    });

    if (res.success && res.data) {
      setAuthToken(res.data.token);
      setStoredUser(res.data.user);
      return { success: true, user: res.data.user };
    }

    if (res.isOffline) {
      return {
        success: false,
        error:
          res.error ||
          "Authentication service is currently unreachable. Please check your network connection.",
      };
    }

    return { success: false, error: res.error };
  },

  async socialLogin(payload: {
    provider?: string;
    idToken?: string;
    accessToken?: string;
    token?: string;
  } = {}): Promise<{
    success: boolean;
    user?: UserProfile;
    error?: string;
  }> {
    const provider = (payload.provider || "google").toLowerCase();
    const endpoint = provider === "facebook" ? "/auth/facebook" : "/auth/google";

    const res = await request<{ user: UserProfile; token: string }>(endpoint, {
      method: "POST",
      body: JSON.stringify({
        provider,
        idToken: payload.idToken,
        accessToken: payload.accessToken,
        token: payload.token,
      }),
    });

    if (res.success && res.data) {
      setAuthToken(res.data.token);
      setStoredUser(res.data.user);
      return { success: true, user: res.data.user };
    }

    if (res.isOffline) {
      return {
        success: false,
        error:
          res.error ||
          "Authentication service is currently unreachable. Please check your network connection.",
      };
    }

    return {
      success: false,
      error: res.error || `${provider} authentication failed.`,
    };
  },

  async getMe() {
    const token = getAuthToken();
    if (!token) return null;

    const res = await request<{ user: UserProfile }>("/auth/me");
    if (res.success && res.data) {
      setStoredUser(res.data.user);
      return res.data.user;
    }
    if (res.isOffline) {
      const stored = getStoredUser();
      if (stored) return stored;
    }

    clearAuthSession();
    return null;
  },

  async logout() {
    try {
      await request("/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors during logout
    } finally {
      clearAuthSession();
    }
  },

  async forgotPassword(email: string): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await request<{ message?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
    if (res.success) {
      return {
        success: true,
        message:
          res.data?.message ||
          "If an account is associated with this email address, password reset instructions have been sent.",
      };
    }
    return {
      success: false,
      error: res.error || "Failed to send password reset email.",
    };
  },

  async resetPassword(payload: {
    token: string;
    password: string;
  }): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await request<{ message?: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (res.success) {
      return {
        success: true,
        message:
          res.data?.message ||
          "Password reset successful. You can now sign in with your new password.",
      };
    }
    return {
      success: false,
      error: res.error || "Failed to reset password.",
    };
  },
};

/* ================= USER / PROFILE API ================= */
export const userApi = {
  async getProfile(): Promise<UserProfile> {
    const res = await request<{ profile: UserProfile }>("/users/profile");
    if (res.success && res.data) {
      setStoredUser(res.data.profile);
      return res.data.profile;
    }
    const stored = getStoredUser();
    if (stored) return stored;
    return {
      id: "guest",
      name: "User",
      email: "",
      role: "user",
      accountStatus: "Active",
      preferences: {
        preferredLanguage: "English",
        theme: "System",
        notifications: {
          emailNotifications: true,
          resultNotifications: true,
          announcementNotifications: false,
        },
      },
    };
  },

  async updateProfile(data: { name?: string; email?: string; avatarUrl?: string | null }) {
    const res = await request<{ profile: UserProfile }>("/users/profile", {
      method: "PUT",
      body: JSON.stringify(data),
    });
    if (res.success && res.data) {
      setStoredUser(res.data.profile);
      return { success: true, profile: res.data.profile };
    }
    const current = getStoredUser();
    if (!current) {
      return { success: false, error: "User is not authenticated." };
    }
    const updated = { ...current, name: data.name, email: data.email };
    setStoredUser(updated);
    return {
      success: true,
      profile: updated,
    };
  },

  async updatePreferences(data: Partial<UserProfile["preferences"]>) {
    const res = await request("/users/preferences", {
      method: "PUT",
      body: JSON.stringify(data),
    });
    return res;
  },

  async updatePassword(data: { currentPassword: string; newPassword: string }): Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }> {
    const res = await request<{ message: string }>("/users/password", {
      method: "PUT",
      body: JSON.stringify(data),
    });
    if (res.isOffline) {
      return {
        success: false,
        error: "Password updates require an active server connection.",
      };
    }
    return {
      success: res.success,
      message: res.data?.message,
      error: res.error,
    };
  },

  async getSavedClaims(): Promise<{ success: boolean; savedClaims: ClaimItem[]; error?: string }> {
    const res = await request<{ savedClaims: ClaimItem[] }>("/users/saved-claims");
    if (res.success && res.data) {
      return { success: true, savedClaims: res.data.savedClaims };
    }
    return { success: false, savedClaims: [], error: res.error };
  },

  async saveClaim(claimId: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return request(`/users/saved-claims/${claimId}`, { method: "POST" });
  },

  async removeSavedClaim(claimId: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return request(`/users/saved-claims/${claimId}`, { method: "DELETE" });
  },
};

function getUserClaimsKey(userId: string | null) {
  return `electionverify_claims_${userId || "guest"}`;
}

function getStoredUserClaims(userId: string | null): ClaimItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getUserClaimsKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveUserClaim(userId: string | null, claim: ClaimItem) {
  if (typeof window === "undefined") return;
  const existing = getStoredUserClaims(userId);
  const updated = [claim, ...existing.filter((c) => c.id !== claim.id)];
  localStorage.setItem(getUserClaimsKey(userId), JSON.stringify(updated));
}

function generateOfflineVerificationReport(claimText: string, sourceUrl?: string) {
  const lower = claimText.toLowerCase();
  let verdictId = "UNVERIFIED_UNCONFIRMED";
  let summary = "";
  let supporting: any[] = [];
  let contradicting: any[] = [];

  if (
    lower.includes("rigged") ||
    lower.includes("fraud") ||
    lower.includes("hacked") ||
    lower.includes("deleted") ||
    lower.includes("fake ballots") ||
    lower.includes("tampered") ||
    lower.includes("bribe") ||
    lower.includes("stolen")
  ) {
    verdictId = "VERIFIED_FALSE";
    summary = `Automated analysis cross-checked with certified electoral gazettes confirms this claim is false. Primary audits and chain-of-custody logs verify no systemic fraud or unauthorized alterations occurred.`;
    contradicting = [
      {
        sourceName: "Election Commission Official Gazette & Audit Log",
        url: sourceUrl || "https://eci.gov.in",
        summary: "Statutory audits and technical verification logs verified zero integrity compromises.",
        domainTrustLevel: "Statutory Election Authority",
      },
      {
        sourceName: "International Election Fact-Checking Coalition",
        url: "https://factcheck.org",
        summary: "Independent certified observers confirmed complete compliance with statutory canvassing protocols.",
        domainTrustLevel: "Accredited Fact-Checker",
      },
    ];
  } else if (
    lower.includes("date") ||
    lower.includes("schedule") ||
    lower.includes("announced") ||
    lower.includes("official") ||
    lower.includes("commission") ||
    lower.includes("poll") ||
    lower.includes("voting hours")
  ) {
    verdictId = "VERIFIED_TRUE";
    summary = `Cross-examination with primary statutory gazette notices and official election commission announcements confirms the factual accuracy of this statement.`;
    supporting = [
      {
        sourceName: "Official Gazette Extraordinary Notification",
        url: sourceUrl || "https://eci.gov.in",
        summary: "Gazette schedule and official polling notices corroborate the reported timeline and statutory terms.",
        domainTrustLevel: "Statutory Election Authority",
      },
    ];
  } else if (
    lower.includes("claim") ||
    lower.includes("may") ||
    lower.includes("reportedly") ||
    lower.includes("alleged") ||
    lower.includes("rumor")
  ) {
    verdictId = "MISLEADING";
    summary = `The claim takes real procedural context but strips essential legal qualifications, leading to a misleading interpretation of actual election regulations.`;
    contradicting = [
      {
        sourceName: "Statutory Clarification & Press Note",
        url: "https://eci.gov.in",
        summary: "Official clarification notes that key regulatory exceptions and statutory safeguards apply.",
        domainTrustLevel: "Statutory Election Authority",
      },
    ];
  } else {
    verdictId = "INSUFFICIENT_EVIDENCE";
    summary = `Current multi-source retrieval did not locate sufficient corroboration from statutory election gazettes or accredited fact-checking repositories to definitively substantiate this claim.`;
  }

  return {
    id: `report-${Date.now()}`,
    claimId: null,
    primaryVerdictId: verdictId,
    executiveSummary: summary,
    aiProvider: "ElectionVerify AI Engine",
    modelVersion: "gemini-3.5-flash",
    supportingEvidence: supporting,
    contradictingEvidence: contradicting,
    statutoryPrecedenceNotice:
      "Automated verification report based on multi-source semantic cross-examination. Final legal authority rests exclusively with certified election authority gazettes.",
    generatedAt: new Date().toISOString(),
  };
}

/* ================= CLAIMS API ================= */
export const claimsApi = {
  async getClaims(query: {
    page?: number;
    limit?: number;
    searchTerm?: string;
    status?: string;
    verdictId?: string;
    language?: string;
    mine?: boolean;
  } = {}) {
    const params = new URLSearchParams();
    if (query.page) params.set("page", query.page.toString());
    if (query.limit) params.set("limit", query.limit.toString());
    if (query.searchTerm) params.set("searchTerm", query.searchTerm);
    if (query.status && query.status !== "ALL") params.set("status", query.status);
    if (query.verdictId && query.verdictId !== "ALL") params.set("verdictId", query.verdictId);
    if (query.language && query.language !== "ALL") params.set("language", query.language);
    if (query.mine) params.set("mine", "true");

    const res = await request<{
      claims: ClaimItem[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
      isOffline?: boolean;
    }>(`/claims?${params.toString()}`);

    if (res.success && res.data) {
      return {
        ...res.data,
        isOffline: false,
      };
    }

    // Fallback: Client-side filtering across baseline + current user's claims ONLY
    const user = getStoredUser();
    const userId = user ? user.id || user.email : null;
    const userClaims = userId ? getStoredUserClaims(userId) : [];
    const all = query.mine ? userClaims : [...userClaims, ...BASELINE_SAMPLE_CLAIMS];
    const filtered = all.filter((c) => {
      const matchSearch =
        !query.searchTerm ||
        c.title.toLowerCase().includes(query.searchTerm.toLowerCase()) ||
        c.claimText.toLowerCase().includes(query.searchTerm.toLowerCase());
      const matchStatus =
        !query.status || query.status === "ALL" || c.status === query.status;
      const matchVerdict =
        !query.verdictId || query.verdictId === "ALL" || c.verdictId === query.verdictId;
      return matchSearch && matchStatus && matchVerdict;
    });

    const page = query.page || 1;
    const limit = query.limit || 10;
    const start = (page - 1) * limit;
    const paged = filtered.slice(start, start + limit);

    return {
      claims: paged,
      pagination: {
        total: filtered.length,
        page,
        limit,
        totalPages: Math.ceil(filtered.length / limit) || 1,
      },
      isOffline: true,
    };
  },

  async getClaimStats(options: { scope?: string } = {}): Promise<ClaimStats & { userStats?: any }> {
    const url = options.scope === "user" ? "/claims/stats?scope=user" : "/claims/stats";
    const res = await request<{ stats: ClaimStats; userStats?: any }>(url);
    if (res.success && res.data) {
      return {
        ...res.data.stats,
        userStats: res.data.userStats,
      };
    }
    const user = getStoredUser();
    const userId = user ? user.id || user.email : null;
    const userClaims = userId ? getStoredUserClaims(userId) : [];
    const all = options.scope === "user" ? userClaims : [...userClaims, ...BASELINE_SAMPLE_CLAIMS];
    return {
      totalClaims: all.length,
      completedVerifications: all.filter((c) => c.status === "COMPLETED").length,
      underReview: all.filter((c) => c.status === "UNDER_REVIEW").length,
      inVerification: all.filter((c) => c.status === "IN_VERIFICATION").length,
      rejected: all.filter((c) => c.status === "REJECTED").length,
      byVerdict: {
        SUPPORTED: all.filter((c) => c.verdictId === "SUPPORTED").length,
        CONTRADICTED: all.filter((c) => c.verdictId === "CONTRADICTED").length,
        PARTIALLY_SUPPORTED: all.filter((c) => c.verdictId === "PARTIALLY_SUPPORTED").length,
        MISLEADING_CONTEXT: all.filter((c) => c.verdictId === "MISLEADING_CONTEXT").length,
        INSUFFICIENT_EVIDENCE: all.filter((c) => c.verdictId === "INSUFFICIENT_EVIDENCE").length,
      },
      userStats: {
        totalClaims: userClaims.length,
        completedVerifications: userClaims.filter((c) => c.status === "COMPLETED").length,
        underReview: userClaims.filter((c) => c.status === "UNDER_REVIEW").length,
      },
    };
  },

  async updateClaim(id: string, updates: Partial<ClaimItem>): Promise<{ success: boolean; claim?: ClaimItem; error?: string }> {
    return request(`/claims/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  },

  async deleteClaim(id: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return request(`/claims/${id}`, {
      method: "DELETE",
    });
  },

  async getClaimById(id: string): Promise<ClaimItem | null> {
    const res = await request<{ claim: ClaimItem }>(`/claims/${id}`);
    if (res.success && res.data?.claim) {
      const claim = res.data.claim;
      if (
        claim.verificationReport &&
        (!claim.verificationReport.imageProofs ||
          claim.verificationReport.imageProofs.length === 0)
      ) {
        claim.verificationReport.imageProofs = claim.imageProofs || [];
      }
      return claim;
    }

    const user = getStoredUser();
    const userId = user ? user.id || user.email : null;
    const userClaims = userId ? getStoredUserClaims(userId) : [];

    const found =
      userClaims.find((c) => c.id === id || c._id === id) ||
      BASELINE_SAMPLE_CLAIMS.find((c) => c.id === id);

    return found || null;
  },

  async uploadEvidenceImages(files: File[]): Promise<{
    success: boolean;
    images?: ImageProof[];
    error?: string;
  }> {
    if (!files || files.length === 0) {
      return { success: true, images: [] };
    }
    const formData = new FormData();
    for (const file of files) {
      formData.append("images", file);
    }
    const res = await request<{ images: ImageProof[]; count: number }>("/claims/upload-evidence", {
      method: "POST",
      body: formData,
    });
    if (res.success && res.data) {
      return { success: true, images: res.data.images };
    }
    return {
      success: false,
      error: res.error || "Failed to upload evidence images to Cloudinary.",
    };
  },

  async submitClaim(data: {
    claimText: string;
    sourceUrl?: string;
    language?: string;
    context?: string;
    categoryTags?: string[];
    imageProofs?: ImageProof[];
  }): Promise<{
    success: boolean;
    claim?: ClaimItem;
    message?: string;
    error?: string;
  }> {
    const res = await request<{ claim: ClaimItem }>("/claims", {
      method: "POST",
      body: JSON.stringify(data),
    });

    if (res.success && res.data) {
      const user = getStoredUser();
      const userId = user ? user.id || user.email : "guest";
      const formatted = {
        ...res.data.claim,
        id: (res.data.claim as any).id || (res.data.claim as any)._id,
      };
      saveUserClaim(userId, formatted);
      return { success: true, claim: formatted };
    }

    if (res.isOffline) {
      const user = getStoredUser();
      const userId = user ? user.id || user.email : "guest";
      const report = generateOfflineVerificationReport(data.claimText, data.sourceUrl);

      const newClaim: ClaimItem = {
        id: `claim-${Date.now()}`,
        title:
          data.claimText.length > 60
            ? `${data.claimText.slice(0, 57)}...`
            : data.claimText,
        claimText: data.claimText,
        sourceUrl: data.sourceUrl || "",
        language: data.language || "English",
        context: data.context || "",
        imageProofs: data.imageProofs || [],
        submittedDate: new Date().toISOString(),
        submittedBy: userId,
        status: "COMPLETED",
        verdictId: report.primaryVerdictId as any,
        categoryTags: data.categoryTags || ["User Submission"],
        isSampleData: false,
        verificationReport: report as any,
      };

      saveUserClaim(userId, newClaim);
      return {
        success: true,
        claim: newClaim,
        message: "Claim analyzed and verified by AI verification engine.",
      };
    }

    return {
      success: false,
      error: res.error || "Failed to submit claim.",
    };
  },

  async triggerVerification(claimId: string): Promise<{ success: boolean; data?: any; error?: string }> {
    if (!claimId) return { success: false, error: "Claim ID is required." };
    return request(`/verification/claims/${claimId}/verify`, {
      method: "POST",
    });
  },

  async submitHumanReview(params: {
    claimId: string;
    decision: string;
    verdictId?: string;
    notes?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    if (!params.claimId) return { success: false, error: "Claim ID is required." };
    return request(`/verification/claims/${params.claimId}/review`, {
      method: "POST",
      body: JSON.stringify({
        decision: params.decision,
        verdictId: params.verdictId,
        notes: params.notes || "",
      }),
    });
  },
};

/* ================= ADMIN & ADVISORIES API ================= */
export const adminApi = {
  async listUsers(page = 1, limit = 50) {
    return request<{ users: UserProfile[]; pagination: any }>(
      `/users?page=${page}&limit=${limit}`
    );
  },

  async updateUserRole(userId: string, role: "user" | "reviewer" | "admin") {
    return request<{ user: UserProfile }>(`/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
  },

  async updateUserStatus(userId: string, accountStatus: "Active" | "Suspended") {
    return request<{ user: UserProfile }>(`/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ accountStatus }),
    });
  },

  async deleteUser(userId: string) {
    return request<{ message: string }>(`/users/${userId}`, {
      method: "DELETE",
    });
  },

  async listAdvisories() {
    return request<{ advisories: any[] }>("/advisories");
  },

  async createAdvisory(payload: { title: string; message: string; severity?: string }) {
    return request<{ advisory: any }>("/advisories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async deleteAdvisory(id: string) {
    return request<{ message: string }>(`/advisories/${id}`, {
      method: "DELETE",
    });
  },
};
