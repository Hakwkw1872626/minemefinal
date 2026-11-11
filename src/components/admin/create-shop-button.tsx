"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { Button, ErrorBox, Field, Input } from "@/components/ui/primitives";
import { CredentialsModal, Modal, PasswordInput, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

export function CreateShopButton({ variant = "primary" }: { variant?: "primary" | "soft" }) {
  const t = useTranslations("shops"); const tc = useTranslations("common");
  const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true); setError(null);
    const r = await api<{ ownerLogin: string; tempPassword: string }>("/api/admin/shops", "POST", {
      name: f.get("name"), address: f.get("address"), phone: f.get("phone"),
      owner: { fullName: f.get("ownerName"), login: f.get("ownerLogin"), password: f.get("ownerPassword") },
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); setCreds({ login: r.ownerLogin, password: r.tempPassword });
    toast.success(t("created")); router.refresh();
  }

  return (
    <>
      <Button variant={variant} onClick={() => { setError(null); setOpen(true); }}><Plus size={18} />{t("new")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("new")}>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("name")}><Input name="name" required minLength={2} maxLength={80} autoComplete="off" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("phone")}><Input name="phone" type="tel" inputMode="tel" maxLength={32} placeholder="+998" /></Field>
            <Field label={t("address")}><Input name="address" maxLength={200} /></Field>
          </div>
          <div className="rounded-2xl bg-surface-2 p-4 space-y-4">
            <p className="text-sm font-semibold">{t("owner")}</p>
            <Field label={t("ownerName")}><Input name="ownerName" required minLength={2} maxLength={80} autoComplete="off" /></Field>
            <Field label={t("ownerLogin")} hint={t("loginHint")}>
              <Input name="ownerLogin" required minLength={3} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
            </Field>
            <Field label={t("ownerPassword")} hint={t("ownerPasswordHint")}>
              <PasswordInput name="ownerPassword" maxLength={72} autoComplete="new-password" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
            <Button type="submit" loading={loading}>{tc("create")}</Button>
          </div>
        </form>
      </Modal>
      {creds && (
        <CredentialsModal open onClose={() => setCreds(null)} title={t("credentialsTitle")} note={t("credentialsNote")} login={creds.login} password={creds.password} />
      )}
    </>
  );
}
