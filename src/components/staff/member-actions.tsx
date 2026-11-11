"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ban, CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import { Button, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { ConfirmModal, CredentialsModal, Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";
import { PermissionsChecklist } from "./permissions-checklist";
import { useRoleLabel, type RoleLite } from "./role-label";

export type MemberLite = { id: string; fullName: string; roleId: string; active: boolean; effective: string[]; isOwner: boolean };

export function MemberActions({ shopId, member, roles, actorPerms, canEdit }: { shopId: string; member: MemberLite; roles: RoleLite[]; actorPerms: string[]; canEdit: boolean }) {
  const t = useTranslations("staff"); const tc = useTranslations("common");
  const errText = useErrorText(); const roleLabel = useRoleLabel(); const router = useRouter(); const toast = useToast();
  const can = new Set(actorPerms);
  const [modal, setModal] = useState<"edit" | "reset" | "active" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);
  const [name, setName] = useState(member.fullName);
  const [roleId, setRoleId] = useState(member.roleId);
  const [perms, setPerms] = useState<string[]>(member.effective);
  const roleById = (id: string) => roles.find((r) => r.id === id);
  const selectable = roles.filter((r) => r.key !== "owner");

  function openEdit() { setName(member.fullName); setRoleId(member.roleId); setPerms(member.effective); setError(null); setModal("edit"); }
  function pickRole(id: string) { setRoleId(id); setPerms(roleById(id)?.permissions ?? []); }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null);
    const r = await api(`/api/shops/${shopId}/staff/${member.id}`, "PATCH", { fullName: name, roleId, permissions: perms });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setModal(null); toast.success(tc("saved")); router.refresh();
  }
  async function reset() {
    setLoading(true);
    const r = await api<{ login: string; tempPassword: string }>(`/api/shops/${shopId}/staff/${member.id}/reset-password`, "POST");
    setLoading(false); setModal(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    setCreds({ login: r.login, password: r.tempPassword }); router.refresh();
  }
  async function toggleActive() {
    setLoading(true);
    const r = await api(`/api/shops/${shopId}/staff/${member.id}/active`, "POST", { active: !member.active });
    setLoading(false); setModal(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(tc("saved")); router.refresh();
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {canEdit && <Button size="sm" variant="soft" className="col-span-2" onClick={openEdit}><ShieldCheck size={16} />{t("editRights")}</Button>}
        <Button size="sm" variant="secondary" onClick={() => setModal("reset")}><KeyRound size={16} />{t("resetPassword")}</Button>
        <Button size="sm" variant="secondary" onClick={() => setModal("active")}>
          {member.active ? <Ban size={16} /> : <CheckCircle2 size={16} />}{member.active ? tc("block") : tc("activate")}
        </Button>
      </div>

      <Modal open={modal === "edit"} onClose={() => setModal(null)} title={t("editTitle")}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("fullName")}><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></Field>
          <Field label={t("role")}>
            <Select value={roleId} onChange={(e) => pickRole(e.target.value)}>
              {selectable.map((r) => <option key={r.id} value={r.id} disabled={!r.permissions.every((p) => can.has(p))}>{roleLabel(r)}</option>)}
            </Select>
          </Field>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{t("permissions")}</p>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPerms(roleById(roleId)?.permissions ?? [])}>{t("resetToRole")}</Button>
            </div>
            <PermissionsChecklist value={perms} onChange={setPerms} allowed={actorPerms} />
          </div>
          <div className="sticky bottom-0 -mx-5 grid grid-cols-2 gap-3 border-t border-line bg-surface px-5 pt-3">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>{tc("cancel")}</Button>
            <Button type="submit" loading={loading}>{tc("save")}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal open={modal === "reset"} onClose={() => setModal(null)} onConfirm={reset} loading={loading}
        title={t("resetPassword")} message={t("resetConfirm", { name: member.fullName })} confirmLabel={t("resetPassword")} />
      <ConfirmModal open={modal === "active"} onClose={() => setModal(null)} onConfirm={toggleActive} loading={loading} danger={member.active}
        title={member.active ? t("blockTitle") : t("activateTitle")}
        message={member.active ? t("blockConfirm", { name: member.fullName }) : t("activateConfirm", { name: member.fullName })}
        confirmLabel={member.active ? tc("block") : tc("activate")} />
      {creds && <CredentialsModal open onClose={() => setCreds(null)} title={t("resetDone")} note={t("resetNote")} login={creds.login} password={creds.password} />}
    </>
  );
}
