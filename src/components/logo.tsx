import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight text-slate-900">
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
        <rect x="2" y="13" width="5" height="9" rx="1.5" className="fill-brand-300" />
        <rect x="9.5" y="7" width="5" height="15" rx="1.5" className="fill-brand-500" />
        <rect x="17" y="2" width="5" height="20" rx="1.5" className="fill-brand-700" />
      </svg>
      <span>{APP_NAME}</span>
    </Link>
  );
}
