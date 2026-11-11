import Link from "next/link";
import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState, linkBtn } from "@/components/ui/primitives";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-5">
      <EmptyState icon={<SearchX size={26} />} title={t("not_found")} action={<Link href="/" className={linkBtn()}>{t("toHome")}</Link>} />
    </main>
  );
}
