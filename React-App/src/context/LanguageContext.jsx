import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { LANGUAGE_OPTIONS, translate } from "../constants/translations.js";
import { applyDomTranslations } from "../utils/domTranslator.js";

const LANGUAGE_STORAGE_KEY = "electionverify_language";

const LanguageContext = createContext({
  language: "English",
  setLanguage: () => {},
  t: (key) => key,
  languages: LANGUAGE_OPTIONS,
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    if (typeof window === "undefined") return "English";
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && LANGUAGE_OPTIONS.some((l) => l.code === saved)) {
      return saved;
    }
    return "English";
  });

  const setLanguage = useCallback((nextLang) => {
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

    let timer = null;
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

  const t = useCallback((key) => translate(language, key), [language]);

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
