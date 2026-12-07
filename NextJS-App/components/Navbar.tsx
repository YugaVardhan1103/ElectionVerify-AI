"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { NotificationBell } from "@/components/NotificationBell";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const getLinkClass = (path: string) => {
    const isActive = pathname === path;
    return `transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded px-2.5 py-1 text-sm ${
      isActive
        ? "font-semibold text-brand-600 dark:text-brand-400"
        : "text-text-secondary hover:text-text-primary"
    }`;
  };

  const handleLogout = () => {
    logout();
    closeMobileMenu();
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface text-text-primary shadow-sm">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4"
      >
        {/* Brand Logo Link */}
        <Link
          href="/"
          onClick={closeMobileMenu}
          className="flex items-center gap-2 rounded text-2xl font-bold tracking-tight text-text-primary transition-colors hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:text-brand-400"
        >
          <img src="/electionverify-logo.png" alt="ElectionVerify AI Logo" className="h-9 w-9" />
          ElectionVerify AI
        </Link>

        {/* Desktop Navigation Links & Controls */}
        <div className="hidden items-center gap-6 sm:flex">
          {!isAuthenticated ? (
            <>
              <Link href="/" className={getLinkClass("/")}>
                {t("nav.home")}
              </Link>
              <Link href="/login" className={getLinkClass("/login")}>
                {t("nav.login")}
              </Link>
              <Link href="/signup" className={getLinkClass("/signup")}>
                {t("nav.signup")}
              </Link>
            </>
          ) : user?.role === "admin" ? (
            <>
              <Link href="/profile" className={getLinkClass("/profile")}>
                {t("nav.profile")}
              </Link>
              <Link href="/admin" className={getLinkClass("/admin")}>
                {t("nav.admin")}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded px-2.5 py-1 text-sm font-medium text-text-secondary transition-colors hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {t("nav.logout")}
              </button>
            </>
          ) : (
            <>
              <Link href="/dashboard" className={getLinkClass("/dashboard")}>
                {t("nav.dashboard")}
              </Link>
              <Link href="/submit-claim" className={getLinkClass("/submit-claim")}>
                {t("nav.submitClaim")}
              </Link>
              <Link
                href="/verification-history"
                className={getLinkClass("/verification-history")}
              >
                {t("nav.history")}
              </Link>
              <Link href="/profile" className={getLinkClass("/profile")}>
                {t("nav.profile")}
              </Link>
              <NotificationBell />
              {user?.avatarUrl ? (
                <Link
                  href="/profile"
                  className="flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  title={user.name || "Profile"}
                >
                  <img
                    src={user.avatarUrl}
                    alt={user.name || "User"}
                    className="h-8 w-8 rounded-full object-cover ring-2 ring-brand-500/30"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                </Link>
              ) : null}
              <button
                type="button"
                onClick={handleLogout}
                className="rounded px-2.5 py-1 text-sm font-medium text-text-secondary transition-colors hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {t("nav.logout")}
              </button>
            </>
          )}

          {user?.role !== "admin" && <LanguageSwitcher />}

          {/* Theme Toggle Button (Desktop) */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === "Dark" ? "light" : "dark"} mode`}
            title={`Switch to ${resolvedTheme === "Dark" ? "light" : "dark"} mode`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary transition-colors hover:bg-slate-100 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"
          >
            {resolvedTheme === "Dark" ? (
              <svg
                className="h-5 w-5 text-amber-400"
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
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            ) : user?.role === "admin" ? (
              <>
                <Link
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/profile")}
                >
                  Profile
                </Link>
                <Link
                  href="/admin"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/admin")}
                >
                  Admin
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded px-2.5 py-1 text-left text-sm font-medium text-danger hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Logout
                </button>
              </>
            ) : (
              <svg
                className="h-5 w-5 text-slate-600 dark:text-slate-300"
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
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
            )}
          </button>
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 sm:hidden">
          {isAuthenticated && user?.role !== "admin" && <NotificationBell />}
          {user?.role !== "admin" && <LanguageSwitcher />}
          {/* Mobile Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === "Dark" ? "light" : "dark"} mode`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary transition-colors hover:bg-slate-100 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"
          >
            {resolvedTheme === "Dark" ? (
              <svg
                className="h-4 w-4 text-amber-400"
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
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            ) : user?.role === "admin" ? (
              <>
                <Link
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/profile")}
                >
                  Profile
                </Link>
                <Link
                  href="/admin"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/admin")}
                >
                  Admin
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded px-2.5 py-1 text-left text-sm font-medium text-danger hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Logout
                </button>
              </>
            ) : (
              <svg
                className="h-4 w-4 text-slate-600 dark:text-slate-300"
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
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
            )}
          </button>

          {/* Hamburger Menu Button */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation"
            aria-label="Toggle mobile menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary transition-colors hover:bg-slate-100 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"
          >
            {isMobileMenuOpen ? (
              <svg
                className="h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : user?.role === "admin" ? (
              <>
                <Link
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/profile")}
                >
                  Profile
                </Link>
                <Link
                  href="/admin"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/admin")}
                >
                  Admin
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded px-2.5 py-1 text-left text-sm font-medium text-danger hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Logout
                </button>
              </>
            ) : (
              <svg
                className="h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Dropdown */}
      {isMobileMenuOpen && (
        <div
          id="mobile-navigation"
          className="border-t border-border bg-surface px-6 py-4 sm:hidden"
        >
          <div className="flex flex-col space-y-3">
            {!isAuthenticated ? (
              <>
                <Link href="/" onClick={closeMobileMenu} className={getLinkClass("/")}>
                  Home
                </Link>
                <Link href="/login" onClick={closeMobileMenu} className={getLinkClass("/login")}>
                  Login
                </Link>
                <Link href="/signup" onClick={closeMobileMenu} className={getLinkClass("/signup")}>
                  Sign Up
                </Link>
              </>
            ) : user?.role === "admin" ? (
              <>
                <Link
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/profile")}
                >
                  Profile
                </Link>
                <Link
                  href="/admin"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/admin")}
                >
                  Admin
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded px-2.5 py-1 text-left text-sm font-medium text-danger hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/dashboard"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/dashboard")}
                >
                  Dashboard
                </Link>
                <Link
                  href="/submit-claim"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/submit-claim")}
                >
                  Submit Claim
                </Link>
                <Link
                  href="/verification-history"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/verification-history")}
                >
                  History
                </Link>
                <Link
                  href="/profile"
                  onClick={closeMobileMenu}
                  className={getLinkClass("/profile")}
                >
                  Profile
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded px-2.5 py-1 text-left text-sm font-medium text-danger hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
