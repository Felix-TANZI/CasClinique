import { redirect } from "next/navigation";
import { exigerRole } from "@/serveur/session";

export default async function Admin() {
  await exigerRole("administrateur");
  redirect("/admin/comptes");
}
