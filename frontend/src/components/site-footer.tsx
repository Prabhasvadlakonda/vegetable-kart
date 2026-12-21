import Link from "next/link";
import { Leaf, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";

import { Logo } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-500">
              Handpicked vegetables, fruits and daily essentials from trusted farms around
              Hyderabad — delivered fresh in 10–30 minutes.
            </p>
            <div className="mt-5 space-y-2 text-sm text-slate-600">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-600" /> Gachibowli & Banjara Hills, Hyderabad
              </p>
              <a
                href="tel:+919381583968"
                className="flex items-center gap-2 transition hover:text-brand-700"
              >
                <Phone className="h-4 w-4 text-brand-600" /> +91 93815 83968
              </a>
              <a
                href="mailto:prabhasvadlakonda59@gmail.com"
                className="flex items-center gap-2 break-all transition hover:text-brand-700"
              >
                <Mail className="h-4 w-4 shrink-0 text-brand-600" /> prabhasvadlakonda59@gmail.com
              </a>
            </div>
          </div>

          <FooterColumn
            title="Shop"
            links={[
              ["All products", "/category/all"],
              ["Leafy vegetables", "/category/leafy-vegetables"],
              ["Fresh fruits", "/category/fruits"],
              ["Grocery essentials", "/category/grocery-essentials"],
              ["Today's offers", "/offers"],
            ]}
          />
          <FooterColumn
            title="Your account"
            links={[
              ["Sign in", "/login"],
              ["Create account", "/register"],
              ["My orders", "/orders"],
              ["My account", "/account"],
              ["Track an order", "/orders"],
            ]}
          />
          <FooterColumn
            title="Company"
            links={[
              ["Why Vegetable Kart", "/#why"],
              ["Freshness promise", "/#why"],
              ["Delivery areas", "/#areas"],
              ["Partner with us", "/login"],
              ["Admin console", "/admin"],
            ]}
          />
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} Vegetable Kart. Made with care in Hyderabad.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Secure payments
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Leaf className="h-3.5 w-3.5 text-brand-600" /> 100% fresh promise
            </span>
            <span>UPI · Cards · COD</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href]) => (
          <li key={`${label}-${href}`}>
            <Link href={href} className="text-sm text-slate-500 transition hover:text-brand-700">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
