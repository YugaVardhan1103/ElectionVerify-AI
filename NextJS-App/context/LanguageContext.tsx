"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { LANGUAGE_OPTIONS, LanguageOption, translate } from "@/constants/translations";
import { applyDomTranslations } from "@/lib/domTranslator";

const LANGUAGE_STORAGE_KEY = "electionverify_language";

interface LanguageContextValue {
  language: string;
  setLanguage: (nextLang: string) => void;
  t: (key: string) => string;
  languages: LanguageOption[];
}

const LanguageContext = createContext<LanguageContextValue>({
  language: "English",
  setLanguage: () => {},
  t: (key: string) => key,
  languages: LANGUAGE_OPTIONS,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<string>("English");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && LANGUAGE_OPTIONS.some((l) => l.code === saved)) {
      setLanguageState(saved);
    }
  }, []);

  const setLanguage = useCallback((nextLang: string) => {
    const valid = LANGUAGE_OPTIONS.some((l) => l.code === nextLang)
      ? nextLang
      : "English";
    setLanguageState(valid);
    if (typeof window !== "undefined") {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, valid);
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const short =
      LANGUAGE_OPTIONS.find((l) => l.code === language)?.short.toLowerCase() || "en";
    document.documentElement.lang = short;

    applyDomTranslations(language);
    if (language === "English") return undefined;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => applyDomTranslations(language), 40);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [language]);

  const t = useCallback((key: string) => translate(language, key), [language]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      languages: LANGUAGE_OPTIONS,
    }),
    [language, setLanguage, t]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
