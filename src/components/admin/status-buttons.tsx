"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ban, CheckCircle2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { ConfirmModal, CredentialsModal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

type Status = "ACTIVE" | "BLOCKED";

export function ShopStatusButton({ shopId, name, status }: { shopId: string; name: string; status: Status }) {
  const t = useTranslations("shops"); const tc = useTranslations("common");
  const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  const blocking = status === "ACTIVE";
  async function run() {
    setLoading(true);
    const r = await api(`/api/admin/shops/${shopId}/status`, "POST", { status: blocking ? "BLOCKED" : "ACTIVE" });
    setLoading(false); setOpen(false);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(tc("saved")); router.refresh();
  }
  return (
    <>
      <Button size="sm" variant={blocking ? "secondary" : "primary"} onClick={() => setOpen(true)}>
        {blocking ? <Ban size={16} /> : <CheckCircle2 size={16} />}{blocking ? tc("block") : tc("activate")}
      </Button>
      <ConfirmModal open={open} onClose={() => setOpen(false)} onConfirm={run} loading={loading} danger={blocking}
        title={blocking ? t("blockTitle") : t("activateTitle")}
        message={blocking ? t("blockConfirm", { name }) : t("activateConfirm", { name })}
        confirmLabel={blocking ? tc("block") : tc("activate")} />
    </>
  );
}

export function UserActions({ userId, name, status }: { userId: string; name: string; status: Status }) {
  const t = useTranslations("users"); const tc = useTranslations("common");
  const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [confirm, setConfirm] = useState<"reset" | "status" | null>(null);
  const [loading, setLoading] = useState(false);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);
  const blocking = status === "ACTIVE";

  async function reset() {
    setLoading(true);
    const r = await api<{ login: string; tempPassword: string }>(`/api/admin/users/${userId}/reset-password`, "POST");
    setLoading(false); setConfirm(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    setCreds({ login: r.login, password: r.tempPassword }); router.refresh();
  }
  async function toggle() {
    setLoading(true);
    const r = await api(`/api/admin/users/${userId}/status`, "POST", { status: blocking ? "BLOCKED" : "ACTIVE" });
    setLoading(false); setConfirm(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(tc("saved")); router.refresh();
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button size="sm" variant="secondary" onClick={() => setConfirm("reset")}><KeyRound size={16} />{t("resetPassword")}</Button>
        <Button size="sm" variant="secondary" onClick={() => setConfirm("status")}>
          {blocking ? <Ban size={16} /> : <CheckCircle2 size={16} />}{blocking ? tc("block") : tc("activate")}
        </Button>
      </div>
      <ConfirmModal open={confirm === "reset"} onClose={() => setConfirm(null)} onConfirm={reset} loading={loading}
        title={t("resetPassword")} message={t("resetConfirm", { name })} confirmLabel={t("resetPassword")} />
      <ConfirmModal open={confirm === "status"} onClose={() => setConfirm(null)} onConfirm={toggle} loading={loading} danger={blocking}
        title={blocking ? tc("block") : tc("activate")} message={blocking ? t("blockConfirm", { name }) : t("activateConfirm", { name })}
        confirmLabel={blocking ? tc("block") : tc("activate")} />
      {creds && <CredentialsModal open onClose={() => setCreds(null)} title={t("resetDone")} note={t("resetNote")} login={creds.login} password={creds.password} />}
    </>
  );
}
