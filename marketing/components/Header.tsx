"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { navPrimary, site } from "@/lib/site";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => setSignedIn(r.ok))
      .catch(() => setSignedIn(false));
  }, [pathname]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition duration-300 ${
        scrolled || open
          ? "border-b border-line/80 bg-forest-deep/90 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mk-container flex h-16 items-center justify-between sm:h-[4.5rem]">
        <Link href="/" className="group flex items-baseline gap-2">
          <span className="font-display text-2xl tracking-[0.04em] text-ink sm:text-[1.7rem]">
            El<span className="text-gold">VIORA</span>
          </span>
          <span className="hidden text-[0.65rem] uppercase tracking-[0.32em] text-muted sm:inline">
            Studios
          </span>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex">
          {navPrimary.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm tracking-wide transition ${
                  active ? "text-gold" : "text-ink/80 hover:text-gold"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <a
            href={site.appUrl}
            className="text-sm text-muted transition hover:text-ink"
            rel="noreferrer"
          >
            Studio
          </a>
          {signedIn ? (
            <Link href="/account" className="text-sm text-ink/85 transition hover:text-gold">
              Account
            </Link>
          ) : (
            <Link href="/login" className="text-sm text-ink/85 transition hover:text-gold">
              Sign in
            </Link>
          )}
          <Link href="/demo" className="mk-btn-primary !py-2.5 !text-xs uppercase tracking-[0.16em]">
            Request demo
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-line text-ink lg:hidden"
          aria-expanded={open}
          aria-label="Toggle menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">Menu</span>
          <span className="flex w-4 flex-col gap-1.5">
            <span className={`h-px bg-current transition ${open ? "translate-y-[3.5px] rotate-45" : ""}`} />
            <span className={`h-px bg-current transition ${open ? "opacity-0" : ""}`} />
            <span className={`h-px bg-current transition ${open ? "-translate-y-[3.5px] -rotate-45" : ""}`} />
          </span>
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-forest-deep/95 px-5 py-6 lg:hidden">
          <div className="flex flex-col gap-4">
            {navPrimary.map((item) => (
              <Link key={item.href} href={item.href} className="text-base text-ink/90">
                {item.label}
              </Link>
            ))}
            <Link href={signedIn ? "/account" : "/login"} className="text-base text-ink/90">
              {signedIn ? "Account" : "Sign in"}
            </Link>
            <Link href="/register" className="text-base text-ink/90">
              Register
            </Link>
            <Link href="/demo" className="mk-btn-primary mt-2 w-full">
              Request demo
            </Link>
            <a href={site.appUrl} className="text-center text-sm text-muted" rel="noreferrer">
              Open Studio · {site.domains.app}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
