import { useEffect, useState } from "react";

type Theme = "light" | "dark" | "system";

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem("stockify-theme");
    return stored === "light" || stored === "dark" ? stored : "system";
  });

  useEffect(() => {
    const colors = window.matchMedia?.("(prefers-color-scheme: dark)");
    function apply() {
      document.documentElement.dataset.theme =
        theme === "system" ? (colors?.matches ? "dark" : "light") : theme;
    }
    localStorage.setItem("stockify-theme", theme);
    apply();
    if (theme === "system") colors?.addEventListener("change", apply);
    return () => colors?.removeEventListener("change", apply);
  }, [theme]);

  return [theme, setTheme] as const;
}

export function useSidebar() {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("stockify-sidebar") === "collapsed",
  );
  useEffect(() => {
    localStorage.setItem(
      "stockify-sidebar",
      collapsed ? "collapsed" : "expanded",
    );
  }, [collapsed]);
  return [collapsed, setCollapsed] as const;
}
