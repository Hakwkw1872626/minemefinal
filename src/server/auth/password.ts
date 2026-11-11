import bcrypt from "bcryptjs";
import { PASSWORD_MAX, PASSWORD_MIN } from "./config";

const COST = 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, COST);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Хеш-пустышка: сравнение выполняется даже для несуществующего логина (одинаковое время ответа).
let dummy: Promise<string> | null = null;
export const dummyHash = () => (dummy ??= bcrypt.hash("dummy-" + Math.random(), COST));

export type PasswordIssue = "short" | "long" | "weak" | "same_as_login";

/** Политика: 8–72 символа, минимум одна буква и одна цифра, не совпадает с логином. */
export function checkPasswordPolicy(password: string, login?: string): PasswordIssue | null {
  if (password.length < PASSWORD_MIN) return "short";
  if (Buffer.byteLength(password) > PASSWORD_MAX) return "long";
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return "weak";
  if (login && password.toLowerCase() === login.toLowerCase()) return "same_as_login";
  return null;
}
