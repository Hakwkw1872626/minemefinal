"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, Share } from "lucide-react";
import { Button } from "./ui/primitives";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);
  return null;
}

export function InstallApp() {
  const t = useTranslations("pwa");
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed) return <p className="text-sm text-muted">{t("installed")}</p>;
  if (evt) return (
    <Button full onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); }}><Download size={18} />{t("install")}</Button>
  );
  if (ios) return <p className="flex items-start gap-2 text-sm text-muted"><Share size={18} className="mt-0.5 shrink-0" /><span>{t("iosHint")}</span></p>;
  return <p className="text-sm text-muted">{t("browserHint")}</p>;
}
