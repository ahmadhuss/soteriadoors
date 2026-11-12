"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useLogout, useSession } from "@/hooks/use-session";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { NavLinks } from "./NavLinks";
import styles from "./AppShell.module.css";

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { user, can } = useSession();
  const logout = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);
  // Stays true after sign-out succeeds so the button stays locked until the login page appears.
  const [signingOut, setSigningOut] = useState(false);

  function signOut() {
    logout.mutate(undefined, {
      onSuccess: () => {
        setSigningOut(true);
        router.replace("/login");
      },
      onError: () => toast.error("Could not sign out. Please try again."),
    });
  }

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>

      <aside className={`${styles.sidebar} ${menuOpen ? styles.open : ""}`} aria-label="Primary">
        <div className={styles.brand}>
          <Link href="/dashboard" className={styles.brandLink} aria-label="Atome home">
            <Logo light />
          </Link>
          <button type="button" className={styles.closeMenu} onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={18} aria-hidden />
          </button>
        </div>
        <NavLinks onNavigate={() => setMenuOpen(false)} />
      </aside>
      {menuOpen ? <button type="button" className={styles.scrim} onClick={() => setMenuOpen(false)} aria-label="Close menu" /> : null}

      <div className={styles.main}>
        <header className={styles.topbar}>
          <button type="button" className={styles.menuButton} onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={20} aria-hidden />
          </button>
          <div className={styles.spacer} />
          {user ? (
            <div className={styles.user}>
              <div className={styles.userText}>
                <span className={styles.userName}>{user.name}</span>
                <span className={styles.userRole}>
                  {user.role === "REVIEWER" ? "Reviewer" : "Admin"}
                  {!can.approve ? " · cannot approve" : ""}
                </span>
              </div>
              <Button variant="secondary" size="sm" icon={<LogOut size={15} aria-hidden />} onClick={signOut} loading={logout.isPending || signingOut}>
                Sign out
              </Button>
            </div>
          ) : null}
        </header>
        <main id="main" className={styles.content}>
          {children}
        </main>
      </div>
    </div>
  );
}
