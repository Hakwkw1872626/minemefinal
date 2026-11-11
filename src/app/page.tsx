import { redirect } from "next/navigation";
import { getSession, homeFor } from "@/server/auth/session";

export default async function Home() {
  const s = await getSession();
  redirect(s ? homeFor(s) : "/login");
}
