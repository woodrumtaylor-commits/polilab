import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-slate-50 px-4 py-12 sm:py-20">
      <Logo />
      <div className="mt-8 w-full max-w-md">{children}</div>
    </main>
  );
}
