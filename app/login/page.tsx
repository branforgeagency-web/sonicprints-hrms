"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  ArrowRight,
  Lock,
  Sparkles,
} from "lucide-react";
import { loginSchema, setupAdminSchema } from "@/lib/validations/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { z } from "zod";

type LoginFormValues = z.input<typeof loginSchema>;
type SetupFormValues = z.input<typeof setupAdminSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [needsSetup, setNeedsSetup] = React.useState<boolean | null>(null);
  const [dbError, setDbError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/auth/status")
      .then((res) => res.json())
      .then((data) => {
        if (data.error) setDbError(data.error);
        setNeedsSetup(Boolean(data.needsSetup));
      })
      .catch(() => {
        setDbError("Unable to reach server status endpoint.");
        setNeedsSetup(false);
      });
  }, []);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const setupForm = useForm<SetupFormValues>({
    resolver: zodResolver(setupAdminSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      department: "Administration",
      designation: "System Administrator",
    },
  });

  async function onLogin(values: LoginFormValues) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Sign in failed");
      return;
    }
    toast.success(`Welcome back, ${data.user.name}`);
    // Return to the page the user originally asked for (only same-site paths).
    const requested = new URLSearchParams(window.location.search).get("redirect");
    const safeRedirect =
      requested && requested.startsWith("/") && !requested.startsWith("//") && !requested.startsWith("/login")
        ? requested
        : null;
    router.push(safeRedirect || data.redirectTo || "/dashboard/employee");
    router.refresh();
  }

  async function onSetup(values: SetupFormValues) {
    const res = await fetch("/api/auth/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Setup failed");
      return;
    }
    toast.success("Admin account created. Welcome to Sonic Prints!");
    router.push(data.redirectTo || "/dashboard/admin");
    router.refresh();
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Luxury Editorial Brand Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#09160e] p-12 text-[#f6f3ec] lg:col-span-7 lg:flex xl:p-16">
        {/* Ambient radial copper & forest light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 18% 18%, rgba(184, 90, 20, 0.22) 0%, transparent 48%), radial-gradient(circle at 85% 82%, rgba(34, 78, 50, 0.35) 0%, transparent 52%)",
          }}
        />
        {/* Fine architectural frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 rounded-2xl border border-[#1d3827]/70"
        />

        {/* Top Brand Lockup */}
        <div className="relative z-10 flex items-center gap-4">
          <div className="rounded-2xl bg-[#faf8f4] p-3 shadow-2xl ring-1 ring-[#b85a14]/40">
            <img
              src="/images/sonic-prints-logo.png"
              alt="Sonic Prints"
              className="h-16 w-auto object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#d9884a]">
              Sonic Prints
            </p>
            <p className="mt-1 text-xs tracking-wider text-[#9db0a2]">
              Enterprise HRMS &amp; Operations Suite
            </p>
          </div>
        </div>

        {/* Center Editorial Statement */}
        <div className="relative z-10 my-auto max-w-xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#b85a14]/35 bg-[#112418]/90 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-[#e6a46e]">
            <Sparkles className="h-3 w-3 text-[#d9884a]" />
            Unified Studio &amp; Workforce Platform
          </div>

          <h1 className="font-serif text-4xl font-normal leading-[1.15] tracking-tight text-[#faf8f4] xl:text-5xl">
            Craftsmanship in every impression.{" "}
            <span className="italic text-[#d9884a]">Precision</span> in every operation.
          </h1>

          <div className="h-px w-20 bg-gradient-to-r from-[#b85a14] to-transparent" />

          <p className="max-w-lg text-sm leading-relaxed text-[#a9bab0]">
            Manage Sonic Prints&apos; workforce, attendance, payroll, print production orders, client billing, and executive analytics from one refined command center.
          </p>
        </div>

        {/* Bottom Luxury Pillars */}
        <div className="relative z-10 grid grid-cols-3 gap-6 border-t border-[#1d3827] pt-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d9884a]">
              01 · People
            </p>
            <p className="mt-1.5 text-xs text-[#c7d3cb]">
              Attendance, Leave &amp; Automated Payroll
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d9884a]">
              02 · Production
            </p>
            <p className="mt-1.5 text-xs text-[#c7d3cb]">
              Client Orders, Projects &amp; Task Tracking
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d9884a]">
              03 · Finance
            </p>
            <p className="mt-1.5 text-xs text-[#c7d3cb]">
              GST Invoices, Expenses &amp; Excel Reports
            </p>
          </div>
        </div>
      </section>

      {/* Right Authentication Sanctuary */}
      <main className="flex flex-col items-center justify-center bg-[#faf8f4] px-6 py-12 sm:px-10 lg:col-span-5">
        <div className="w-full max-w-md space-y-8">
          {/* Mobile/Tablet Logo */}
          <div className="flex flex-col items-center text-center lg:hidden">
            <div className="mb-3 rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-[#e5e0d5]">
              <img
                src="/images/sonic-prints-logo.png"
                alt="Sonic Prints"
                className="h-16 w-auto object-contain"
              />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#b85a14]">
              HRMS &amp; Business Portal
            </p>
          </div>

          {dbError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              Database notice: {dbError}. Ensure `MONGODB_URI` is configured in `.env.local`.
            </div>
          )}

          {needsSetup === null ? (
            <div className="flex items-center justify-center rounded-2xl border border-[#e5e0d5] bg-white py-16 shadow-sm">
              <Loader2 className="h-6 w-6 animate-spin text-[#b85a14]" />
            </div>
          ) : needsSetup ? (
            <div className="rounded-2xl border border-[#e5e0d5] bg-white p-8 shadow-[0_20px_50px_-20px_rgba(13,31,20,0.14)] sm:p-10">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#b85a14]">
                  Workspace Initialization
                </p>
                <h2 className="flex items-center gap-2 font-serif text-2xl font-medium text-[#0d1f14]">
                  <ShieldCheck className="h-5 w-5 text-[#b85a14]" />
                  Create Super Admin
                </h2>
                <p className="text-sm text-[#5c665e]">
                  No users exist in MongoDB yet. Establish the primary administrator account.
                </p>
              </div>

              <form onSubmit={setupForm.handleSubmit(onSetup)} className="mt-7 space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="setup-name" className="text-xs uppercase tracking-wider text-[#465249]">
                    Full Name
                  </Label>
                  <Input
                    id="setup-name"
                    autoComplete="name"
                    placeholder="Alex Rivera"
                    className="h-11 border-[#ded9ce] bg-[#fcfbf8]"
                    {...setupForm.register("name")}
                  />
                  {setupForm.formState.errors.name && (
                    <p className="text-xs text-red-600">
                      {setupForm.formState.errors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-email" className="text-xs uppercase tracking-wider text-[#465249]">
                    Work Email
                  </Label>
                  <Input
                    id="setup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@sonicprints.com"
                    className="h-11 border-[#ded9ce] bg-[#fcfbf8]"
                    {...setupForm.register("email")}
                  />
                  {setupForm.formState.errors.email && (
                    <p className="text-xs text-red-600">
                      {setupForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-password" className="text-xs uppercase tracking-wider text-[#465249]">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="setup-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      className="h-11 border-[#ded9ce] bg-[#fcfbf8] pr-11"
                      {...setupForm.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-3 text-[#5c665e] hover:text-[#0d1f14] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {setupForm.formState.errors.password && (
                    <p className="text-xs text-red-600">
                      {setupForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="h-11 w-full bg-gradient-to-r from-[#b85a14] to-[#9a480d] text-sm font-semibold tracking-wide text-white shadow-md hover:from-[#a34e10] hover:to-[#853c09]"
                  disabled={setupForm.formState.isSubmitting}
                >
                  {setupForm.formState.isSubmitting
                    ? "Initializing Workspace..."
                    : "Initialize Admin Account"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#e5e0d5] bg-white p-8 shadow-[0_20px_50px_-20px_rgba(13,31,20,0.14)] sm:p-10">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#b85a14]">
                  Member Access
                </p>
                <h2 className="font-serif text-3xl font-normal tracking-tight text-[#0d1f14]">
                  Welcome back
                </h2>
                <p className="text-sm text-[#5c665e]">
                  Sign in with your Sonic Prints credentials to continue.
                </p>
              </div>

              <form onSubmit={loginForm.handleSubmit(onLogin)} className="mt-8 space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email" className="text-xs uppercase tracking-wider text-[#465249]">
                    Work Email
                  </Label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@sonicprints.com"
                    className="h-11 border-[#ded9ce] bg-[#fcfbf8]"
                    {...loginForm.register("email")}
                  />
                  {loginForm.formState.errors.email && (
                    <p className="text-xs text-red-600">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password" className="text-xs uppercase tracking-wider text-[#465249]">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="h-11 border-[#ded9ce] bg-[#fcfbf8] pr-11"
                      {...loginForm.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-3 text-[#5c665e] hover:text-[#0d1f14] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-red-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="h-11 w-full bg-gradient-to-r from-[#b85a14] to-[#9a480d] text-sm font-semibold tracking-wide text-white shadow-md hover:from-[#a34e10] hover:to-[#853c09]"
                  disabled={loginForm.formState.isSubmitting}
                >
                  {loginForm.formState.isSubmitting ? "Signing In..." : "Sign In to Portal"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <div className="mt-7 flex items-center justify-center gap-2 border-t border-[#f0ede6] pt-5 text-xs text-[#727d75]">
                <Lock className="h-3.5 w-3.5 text-[#b85a14]" />
                <span>Encrypted Session · Role-Based Access Control</span>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
