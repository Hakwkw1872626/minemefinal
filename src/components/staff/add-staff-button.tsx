"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";
import { Button, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { CredentialsModal, Modal, PasswordInput, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";
import { useRoleLabel, type RoleLite } from "./role-label";

export function AddStaffButton({ shopId, roles, actorPerms }: { shopId: string; roles: RoleLite[]; actorPerms: string[] }) {
  const t = useTranslations("staff"); const tc = useTranslations("common"); const ts = useTranslations("shops");
  const errText = useErrorText(); const roleLabel = useRoleLabel(); const router = useRouter(); const toast = useToast();
  const can = new Set(actorPerms);
  const options = roles.filter((r) => r.key !== "owner");
  const allowedRoles = options.filter((r) => r.permissions.every((p) => can.has(p)));
  const firstOk = (allowedRoles.find((r) => r.key === "seller") ?? allowedRoles[0])?.id ?? "";
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true); setError(null);
    const r = await api<{ login: string; tempPassword: string }>(`/api/shops/${shopId}/staff`, "POST", {
      fullName: f.get("fullName"), login: f.get("login"), roleId: f.get("roleId"), password: f.get("password"),
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); setCreds({ login: r.login, password: r.tempPassword });
    toast.success(t("created")); router.refresh();
  }

  return (
    <>
      <Button onClick={() => { setError(null); setOpen(true); }}><UserPlus size={18} />{t("add")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("add")}>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("fullName")}><Input name="fullName" required minLength={2} maxLength={80} autoComplete="off" /></Field>
          <Field label={t("login")} hint={ts("loginHint")}>
            <Input name="login" required minLength={3} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
          </Field>
          <Field label={t("role")}>
            <Select name="roleId" defaultValue={firstOk} required>
              {options.map((r) => <option key={r.id} value={r.id} disabled={!r.permissions.every((p) => can.has(p))}>{roleLabel(r)}</option>)}
            </Select>
          </Field>
          <Field label={t("password")} hint={ts("ownerPasswordHint")}><PasswordInput name="password" maxLength={72} autoComplete="new-password" /></Field>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
            <Button type="submit" loading={loading}>{tc("create")}</Button>
          </div>
        </form>
      </Modal>
      {creds && <CredentialsModal open onClose={() => setCreds(null)} title={ts("credentialsTitle")} note={t("credentialsNote")} login={creds.login} password={creds.password} />}
    </>
  );
}
