"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Sparkles } from "lucide-react";

import { AuthShell } from "@/components/auth-shell";
import { useAuth, useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/states";
import { DEMO_ACCOUNTS } from "@/lib/constants";
import type { Me } from "@/lib/types";

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const { user, loading, login } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function destination(account: Me) {
    if (next && account.role === "customer") return next;
    if (account.role === "admin") return "/admin";
    if (account.role === "delivery_partner") return "/delivery";
    return "/";
  }

  useEffect(() => {
    if (!loading && user) {
      router.replace(destination(user));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const account = await login(email.trim(), password);
      toast(`Welcome back, ${account.name.split(" ")[0]}!`);
      router.replace(destination(account));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setSubmitting(false);
    }
  }

  async function demoLogin(demo: (typeof DEMO_ACCOUNTS)[number]) {
    setError(null);
    setSubmitting(true);
    setEmail(demo.email);
    setPassword(demo.password);
    try {
      const account = await login(demo.email, demo.password);
      toast(`Signed in as ${demo.label.toLowerCase()}`);
      router.replace(destination(account));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoader label="Checking your session…" />;

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to track orders, save addresses and reorder in one tap."
      footer={
        <>
          New to Vegetable Kart?{" "}
          <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />
        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-[34px] rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Sign in <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="mt-6">
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3 w-3" /> Demo accounts
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {DEMO_ACCOUNTS.map((demo) => (
            <button
              key={demo.email}
              type="button"
              disabled={submitting}
              onClick={() => void demoLogin(demo)}
              className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/60 disabled:opacity-60"
            >
              <p className="text-xs font-bold text-ink">{demo.label}</p>
              <p className="mt-0.5 text-[10px] leading-tight text-slate-500">{demo.description}</p>
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-[10px] text-slate-400">
          One tap signs you in with the seeded demo credentials.
        </p>
      </div>
    </AuthShell>
  );
}
