"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { Button } from "./ui/primitives";

export function LogoutButton({ variant = "secondary", full }: { variant?: "secondary" | "ghost"; full?: boolean }) {
  const t = useTranslations("common");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login"); router.refresh();
  }
  return <Button variant={variant} full={full} onClick={logout} loading={loading}><LogOut size={18} />{t("logout")}</Button>;
}
