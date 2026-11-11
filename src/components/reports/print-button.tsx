"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function PrintButton({ label }: { label: string }) {
  return <Button type="button" size="sm" variant="secondary" onClick={() => window.print()}><Printer size={16} />{label}</Button>;
}
