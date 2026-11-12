"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { FolderKanban, LayoutDashboard, PlugZap } from "lucide-react";
import styles from "./AppShell.module.css";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/settings/integrations", label: "Integrations", icon: PlugZap },
];

function Links({ activePath, onNavigate }: { activePath: string | null; onNavigate: () => void }) {
  return (
    <nav className={styles.nav}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = activePath !== null && (activePath === href || activePath.startsWith(`${href}/`));
        return (
          <Link key={href} href={href} onClick={onNavigate} className={`${styles.link} ${active ? styles.active : ""}`} aria-current={active ? "page" : undefined}>
            <Icon size={18} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveLinks({ onNavigate }: { onNavigate: () => void }) {
  return <Links activePath={usePathname()} onNavigate={onNavigate} />;
}

/** The pathname is runtime data, so the active-state version streams in behind a Suspense boundary. */
export function NavLinks({ onNavigate }: { onNavigate: () => void }) {
  return (
    <Suspense fallback={<Links activePath={null} onNavigate={onNavigate} />}>
      <ActiveLinks onNavigate={onNavigate} />
    </Suspense>
  );
}
