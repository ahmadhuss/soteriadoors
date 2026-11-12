"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useLogin, useSession } from "@/hooks/use-session";
import { ApiError } from "@/services/api-response";
import styles from "./LoginForm.module.css";

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const { user } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Stays true after a successful sign-in so the button remains locked until the next page is shown.
  const [navigating, setNavigating] = useState(false);

  // Already signed in (and the user still exists): skip the form.
  useEffect(() => {
    if (user) router.replace("/dashboard");
  }, [user, router]);

  function submit(e: FormEvent) {
    e.preventDefault();
    login.mutate(
      { email, password },
      {
        onSuccess: () => {
          setNavigating(true);
          router.replace("/dashboard");
        },
      },
    );
  }

  const error = login.error instanceof ApiError ? login.error : null;
  const fields = error?.fields ?? {};

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <Logo />
        </div>
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.subtitle}>Use your Atome Manufacturing account to continue.</p>

        <form onSubmit={submit} className={styles.form} noValidate>
          {error && Object.keys(fields).length === 0 ? <InlineAlert tone="danger">{error.message}</InlineAlert> : null}
          <Input label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email?.[0]} required disabled={navigating} />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fields.password?.[0]}
            required
            disabled={navigating}
          />
          <Button type="submit" loading={login.isPending || navigating}>
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
