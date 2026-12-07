"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Card from "@/components/Card";
import FormInput from "@/components/FormInput";
import Button from "@/components/Button";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function AdminLoginPage() {
  const router = useRouter();
  const { isAuthenticated, user, login, logout } = useAuth();
  const { t } = useLanguage();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role === "admin") {
      router.replace("/admin");
    }
  }, [isAuthenticated, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Admin email and password are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await login({
        email: email.trim(),
        password,
        adminOnly: true,
      });
      if (res.success) {
        const storedRaw =
          typeof window !== "undefined" ? localStorage.getItem("electionverify_user") : null;
        const parsed = storedRaw ? JSON.parse(storedRaw) : null;
        if (parsed?.role === "admin") {
          router.replace("/admin");
        } else {
          await logout();
          setError("Access denied. This account does not have administrator privileges.");
        }
      } else {
        setError(res.error || "Invalid administrator credentials.");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-[calc(100vh-73px)] items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-md">
        <Card className="border-brand-500/30 p-8 shadow-xl">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600/15 text-brand-600 dark:text-brand-400">
              <svg
                className="h-6 w-6"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </span>
            <p className="text-xs font-bold tracking-wider text-brand-600 dark:text-brand-400 uppercase">
              Restricted Access
            </p>
            <h1 className="mt-1 text-2xl font-bold text-text-primary">
              {t("admin.loginTitle")}
            </h1>
            <p className="mt-1.5 text-sm text-text-secondary">
              {t("admin.loginSubtitle")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormInput
              id="admin-email"
              label="Administrator Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@electionverify.ai"
              required
            />

            <FormInput
              id="admin-password"
              label="Administrator Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              required
            />

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-danger dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={isSubmitting}
            >
              {t("admin.loginBtn")}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-4 text-center text-xs text-text-secondary">
            Not an administrator?{" "}
            <Link
              href="/login"
              className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
            >
              Return to Standard Login
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
