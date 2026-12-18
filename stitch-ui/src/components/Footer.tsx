import { Link } from "react-router-dom";

import { BUSINESS, telHref } from "../lib/business";

const columns = [
  {
    title: "About",
    links: [
      { label: "Home", to: "/" },
      { label: "Shop collection", to: "/shop" },
    ],
  },
  {
    title: "Collections",
    links: [
      { label: "Bridal", to: "/collection/bridal" },
      { label: "Festive", to: "/collection/festive" },
      { label: "Jewellery", to: "/type/jewellery" },
      { label: "Bangles", to: "/type/bangles" },
      { label: "Cosmetics", to: "/type/cosmetics" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Client account", to: "/account" },
      { label: "Wishlist", to: "/wishlist" },
      { label: "Shopping bag", to: "/cart" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Contact & grievance", to: "/contact" },
      { label: "Returns & refunds", to: "/returns" },
      { label: "Privacy policy", to: "/privacy" },
      { label: "Terms of use", to: "/terms" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="mt-24 bg-primary text-ivory">
      <div className="container-shell grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="max-w-sm">
          <p className="text-[11px] uppercase tracking-[0.35em] text-accent">Uphar</p>
          <h2 className="mt-4 font-display text-3xl">The Signature of Style</h2>
          <p className="mt-4 text-sm leading-7 text-ivory/80">
            Premium Indian jewellery presented with restraint, clarity, and a refined sense of occasion.
          </p>
        </div>

        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="text-[11px] uppercase tracking-[0.3em] text-accent">{column.title}</h3>
            <div className="mt-5 grid gap-3 text-sm text-ivory/80">
              {column.links.map((link) => (
                <Link key={link.label} to={link.to} className="hover:text-accent">
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="border-t border-ivory/10">
        <div className="container-shell flex flex-col gap-2 py-6 text-xs leading-6 text-ivory/70 md:flex-row md:items-center md:justify-between">
          <p>
            {BUSINESS.legalName} · GSTIN {BUSINESS.gstin} · {BUSINESS.address}
          </p>
          <p>
            <a href={telHref(BUSINESS.phone)} className="hover:text-accent">
              {BUSINESS.phone}
            </a>{" "}
            ·{" "}
            <a href={`mailto:${BUSINESS.email}`} className="hover:text-accent">
              {BUSINESS.email}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
