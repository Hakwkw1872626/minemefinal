"use client";
import { useTranslations } from "next-intl";

/** Код ошибки API → текст на текущем языке (без смешивания языков). */
export function useErrorText() {
  const te = useTranslations("errors");
  return (code: string, params?: Record<string, string | number>) => (te.has(code) ? te(code, params) : te("generic"));
}
