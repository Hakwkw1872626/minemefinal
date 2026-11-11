import { z } from "zod";
import { PERMISSIONS } from "@/server/rbac/permissions";
import { loginSchema } from "@/server/admin/schemas";

const fullName = z.string().trim().min(2).max(80);
const perms = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length);

export const createStaffSchema = z.object({
  fullName, login: loginSchema, roleId: z.string().min(1).max(40),
  password: z.string().max(72).optional().transform((v) => v || undefined),
});
export const updateMemberSchema = z.object({
  fullName: fullName.optional(), roleId: z.string().min(1).max(40).optional(), permissions: perms.optional(),
});
export const activeSchema = z.object({ active: z.boolean() });
export const roleSchema = z.object({ name: z.string().trim().min(2).max(40), permissions: perms });
