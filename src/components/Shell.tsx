"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RequireRole, type Profile, type Role } from "@/components/Auth";
import { supabase } from "@/lib/supabase/client";
import { BASE } from "@/lib/base";

const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/site/", label: "My site", roles: ["site_engineer", "dgm", "project_head"] },
  { href: "/approvals/", label: "Approvals", roles: ["project_head", "admin"] },
  { href: "/queue/", label: "Call queue", roles: ["telecaller", "dgm", "project_head", "admin"] },
  { href: "/dashboard/", label: "Dashboard", roles: ["management", "project_head", "admin", "dgm"] },
  { href: "/admin/users/", label: "Users", roles: ["admin"] },
  { href: "/admin/projects/", label: "Projects", roles: ["admin"] },
];

/** Page frame: top bar with the links the user's role allows. Children get the profile. */
export function Shell({ roles, children }: { roles?: Role[]; children: (p: Profile) => React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <RequireRole roles={roles}>
      {(profile) => (
        <div className="flex min-h-screen flex-col">
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-ink px-4 py-3 text-white">
            <Link href="/" className="flex items-center gap-2 font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="rounded-md bg-white p-0.5"><img src={`${BASE}/brand/logo-mark.png`} alt="Jain Housing" width={28} height={34} /></span>
              Mobilise
            </Link>
            <nav className="flex flex-wrap gap-1">
              {NAV.filter((n) => n.roles.includes(profile.role)).map((l) => (
                <Link key={l.href} href={l.href} className={`rounded-md px-3 py-2 text-sm hover:bg-[#2C3138] hover:text-white ${path?.startsWith(l.href) ? "bg-[#2C3138] text-white" : "text-[#C9CCD1]"}`}>
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-3 text-sm text-[#C9CCD1]">
              <span>{profile.full_name}</span>
              <button onClick={async () => { await supabase().auth.signOut(); router.replace("/login/"); }} className="rounded-md px-2 py-1 hover:bg-[#2C3138]">Sign out</button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children(profile)}</main>
        </div>
      )}
    </RequireRole>
  );
}

export function Notice({ tone, children }: { tone: "ok" | "bad"; children: React.ReactNode }) {
  return <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${tone === "ok" ? "bg-[#E3F4E8] text-[#14632F]" : "bg-[#FCE8E8] text-bad"}`}>{children}</p>;
}
