import { z } from "zod";
import { checkPasswordPolicy } from "@/server/auth/password";

export const loginSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/);
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

export const createShopSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: optText(200),
  phone: optText(32),
  owner: z.object({
    fullName: z.string().trim().min(2).max(80),
    login: loginSchema,
    password: z.string().max(72).optional().transform((v) => v || undefined),
  }),
});

export const updateShopSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: optText(200),
  phone: optText(32),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000),
});

export const statusSchema = z.object({ status: z.enum(["ACTIVE", "BLOCKED"]) });

/** Преобразует ошибку валидации в код, понятный интерфейсу. */
export function validationCode(err: z.ZodError, body: unknown): string {
  const path = err.issues[0]?.path.join(".") ?? "";
  if (path === "owner.login") return "login_invalid";
  void body;
  return "validation";
}

export function ownerPasswordIssue(password: string | undefined, login: string) {
  return password ? checkPasswordPolicy(password, login) : null;
}
