"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HOME_BY_ROLE, useAuth } from "@/components/Auth";

export default function Home() {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (auth.status === "ready") router.replace(HOME_BY_ROLE[auth.profile.role]);
    else if (auth.status === "signed-out" || auth.status === "no-profile") router.replace("/login/");
  }, [auth, router]);
  return <p className="p-6 text-muted">Loading…</p>;
}
