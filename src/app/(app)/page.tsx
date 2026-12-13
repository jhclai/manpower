import { redirect } from "next/navigation";
import { requireProfile, HOME_BY_ROLE } from "@/lib/session";

export default async function Home() {
  const { profile } = await requireProfile();
  redirect(HOME_BY_ROLE[profile.role]);
}
