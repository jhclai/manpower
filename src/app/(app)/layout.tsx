import Image from "next/image";
import Link from "next/link";
import { requireProfile, type Role } from "@/lib/session";

const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/site", label: "My site", roles: ["site_engineer", "dgm", "project_head"] },
  { href: "/approvals", label: "Approvals", roles: ["project_head", "admin"] },
  { href: "/queue", label: "Call queue", roles: ["telecaller", "dgm", "project_head", "admin"] },
  { href: "/dashboard", label: "Dashboard", roles: ["management", "project_head", "admin", "dgm"] },
  { href: "/admin/users", label: "Users", roles: ["admin"] },
  { href: "/admin/projects", label: "Projects", roles: ["admin"] },
];

async function signOut() {
  "use server";
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { redirect } = await import("next/navigation");
  redirect("/login");
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile } = await requireProfile();
  const links = NAV.filter((n) => n.roles.includes(profile.role));
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-ink px-4 py-3 text-white">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <span className="rounded-md bg-white p-0.5"><Image src="/brand/logo-mark.png" alt="Jain Housing" width={28} height={34} /></span>
          Mobilise
        </Link>
        <nav className="flex flex-wrap gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm text-[#C9CCD1] hover:bg-[#2C3138] hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <form action={signOut} className="ml-auto flex items-center gap-3 text-sm text-[#C9CCD1]">
          <span>{profile.full_name}</span>
          <button className="rounded-md px-2 py-1 hover:bg-[#2C3138]">Sign out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}

// Per-user pages: every request reads the session, so block on the server instead of prerendering.
export const instant = false;
