"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, ErrorBox, Field, Input } from "./ui/primitives";
import { PasswordInput } from "./ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

export function LoginForm() {
  const t = useTranslations("auth");
  const errText = useErrorText();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true); setError(null);
    const r = await api<{ redirectTo: string }>("/api/auth/login", "POST", { login: f.get("login"), password: f.get("password") });
    if (r.ok) { router.replace(r.redirectTo); router.refresh(); return; }
    setLoading(false);
    setError(errText(r.code, { minutes: r.minutes ?? 15 }));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label={t("login")}>
        <Input name="login" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={64} />
      </Field>
      <Field label={t("password")}>
        <PasswordInput name="password" autoComplete="current-password" required maxLength={200} />
      </Field>
      <Button type="submit" full loading={loading}>{loading ? t("submitting") : t("submit")}</Button>
    </form>
  );
}
