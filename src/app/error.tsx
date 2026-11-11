"use client";
import { useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("errors");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-5">
      <EmptyState icon={<TriangleAlert size={26} />} title={t("generic")} action={<Button onClick={reset}>{t("retry")}</Button>} />
    </main>
  );
}
