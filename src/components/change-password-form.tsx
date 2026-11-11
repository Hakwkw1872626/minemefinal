"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, ErrorBox, Field } from "./ui/primitives";
import { PasswordInput, useToast } from "./ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

/** inline=true: форма в профиле (остаёмся на странице); иначе — принудительная смена пароля с переходом на главную. */
export function ChangePasswordForm({ inline }: { inline?: boolean }) {
  const t = useTranslations("changePassword");
  const errText = useErrorText();
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("newPassword") !== f.get("confirm")) { setError(t("mismatch")); return; }
    setLoading(true); setError(null);
    const r = await api<{ redirectTo: string }>("/api/auth/change-password", "POST", {
      currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword"),
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    if (inline) { formRef.current?.reset(); toast.success(t("done")); router.refresh(); return; }
    router.replace(r.redirectTo); router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label={t("current")}><PasswordInput name="currentPassword" autoComplete="current-password" required maxLength={200} /></Field>
      <Field label={t("new")} hint={t("rules")}><PasswordInput name="newPassword" autoComplete="new-password" required minLength={8} maxLength={72} /></Field>
      <Field label={t("confirm")}><PasswordInput name="confirm" autoComplete="new-password" required minLength={8} maxLength={72} /></Field>
      <Button type="submit" full loading={loading}>{loading ? t("saving") : t("save")}</Button>
    </form>
  );
}
