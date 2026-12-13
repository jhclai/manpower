"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export type Role = "management" | "project_head" | "dgm" | "site_engineer" | "telecaller" | "admin";
export type Profile = { id: string; org_id: string; full_name: string; role: Role; is_active: boolean };

export const HOME_BY_ROLE: Record<Role, string> = {
  site_engineer: "/site/", dgm: "/site/", project_head: "/approvals/", telecaller: "/queue/",
  management: "/dashboard/", admin: "/admin/users/",
};

type AuthState = { status: "loading" } | { status: "signed-out" } | { status: "no-profile" } | { status: "ready"; profile: Profile };
const Ctx = createContext<AuthState>({ status: "loading" });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  useEffect(() => {
    const sb = supabase();
    const load = async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return setState({ status: "signed-out" });
      const { data: profile } = await sb.from("profiles").select("id, org_id, full_name, role, is_active").eq("id", data.user.id).maybeSingle();
      setState(profile && profile.is_active ? { status: "ready", profile: profile as Profile } : { status: "no-profile" });
    };
    load();
    const { data: sub } = sb.auth.onAuthStateChange((event: string) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") load();
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}

/** Renders children only for signed-in users with one of the allowed roles. */
export function RequireRole({ roles, children }: { roles?: Role[]; children: (p: Profile) => React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (auth.status === "signed-out" || auth.status === "no-profile") router.replace(`/login/?error=${auth.status === "no-profile" ? "no-profile" : ""}`);
    else if (auth.status === "ready" && roles && !roles.includes(auth.profile.role)) router.replace(HOME_BY_ROLE[auth.profile.role]);
  }, [auth, roles, router, path]);
  if (auth.status !== "ready" || (roles && !roles.includes(auth.profile.role))) {
    return <p className="p-6 text-muted">Loading…</p>;
  }
  return <>{children(auth.profile)}</>;
}
