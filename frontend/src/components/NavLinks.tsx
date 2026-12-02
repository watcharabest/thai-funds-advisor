"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavLinksProps {
  activeTab: "dashboard" | "config";
  variant: "desktop" | "mobile";
}

export function NavLinks({ activeTab, variant }: NavLinksProps) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  function handleNavClick(href: string) {
    if (pathname !== href) {
      setPendingHref(href);
    }
  }

  if (variant === "desktop") {
    return (
      <nav
        aria-label="Primary navigation"
        className="hidden items-center gap-6 sm:flex"
      >
        <Link
          href="/dashboard"
          onClick={() => handleNavClick("/dashboard")}
          className={`border-b-2 pb-1 text-xs font-medium transition-colors duration-150 ${
            pendingHref === "/dashboard" ? "animate-pulse opacity-60" : ""
          } ${
            activeTab === "dashboard"
              ? "border-zinc-100 text-zinc-100"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Dashboard
        </Link>
        <Link
          href="/config"
          onClick={() => handleNavClick("/config")}
          className={`border-b-2 pb-1 text-xs font-medium transition-colors duration-150 ${
            pendingHref === "/config" ? "animate-pulse opacity-60" : ""
          } ${
            activeTab === "config"
              ? "border-zinc-100 text-zinc-100"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Config
        </Link>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-zinc-800 bg-zinc-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <Link
        href="/dashboard"
        onClick={() => handleNavClick("/dashboard")}
        className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2 text-[10px] font-medium transition-colors ${
          pendingHref === "/dashboard" ? "animate-pulse opacity-60" : ""
        } ${
          activeTab === "dashboard"
            ? "border-zinc-100 text-zinc-100"
            : "border-transparent text-zinc-500 hover:text-zinc-300"
        }`}
      >
        <svg
          aria-hidden="true"
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M17 7h4v4" />
        </svg>
        <span>Dashboard</span>
      </Link>
      <Link
        href="/config"
        onClick={() => handleNavClick("/config")}
        className={`flex flex-col items-center justify-center gap-1 border-t-2 py-2 text-[10px] font-medium transition-colors ${
          pendingHref === "/config" ? "animate-pulse opacity-60" : ""
        } ${
          activeTab === "config"
            ? "border-zinc-100 text-zinc-100"
            : "border-transparent text-zinc-500 hover:text-zinc-300"
        }`}
      >
        <svg
          aria-hidden="true"
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        <span>Config</span>
      </Link>
    </nav>
  );
}
