import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Administration" };

export default async function PageAdmin() {
  await exigerRole("administrateur");
  redirect("/admin/comptes");
}
