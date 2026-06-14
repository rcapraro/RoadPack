"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/**
 * Primary nav links with an active/current-page state. Split out of the
 * (server) TopNav because the active highlight needs usePathname().
 */
export function NavLinks() {
  const pathname = usePathname();
  const t = useTranslations("TopNav");

  const links = [
    { href: "/roadmap", label: t("roadmap") },
    { href: "/products", label: t("products") },
  ];

  return (
    <nav className="flex items-center gap-1 text-sm">
      {links.map((link) => {
        const active =
          pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Button
            key={link.href}
            asChild
            variant={active ? "secondary" : "ghost"}
            size="sm"
          >
            <Link
              href={link.href}
              aria-current={active ? "page" : undefined}
            >
              {link.label}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
