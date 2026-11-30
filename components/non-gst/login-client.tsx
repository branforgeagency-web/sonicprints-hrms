"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return { ok: res.ok, data };
}

/** Separate sign-in for the Without-GST desk. Not linked from the main app. */
export function NonGstLoginClient({ isSet, startInSetup = false }: { isSet: boolean; startInSetup?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"login" | "setup">(isSet && !startInSetup ? "login" : "setup");
  const [busy, setBusy] = React.useState(false);
  const [login, setLogin] = React.useState({ email: "", password: "" });
  const emptySetup = { managerEmail: "", managerPassword: "", email: "", password: "", confirmPassword: "" };
  const [setup, setSetup] = React.useState(emptySetup);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { ok, data } = await post("/api/non-gst/login", login);
    setBusy(false);
    if (!ok) {
      setLogin((l) => ({ ...l, password: "" }));
      toast.error(data.error || "Sign in failed");
      return;
    }
    router.replace("/non-gst");
    router.refresh();
  }

  async function onSetup(e: React.FormEvent) {
    e.preventDefault();
    if (setup.password !== setup.confirmPassword) {
      toast.error("The two passwords don't match");
      return;
    }
    setBusy(true);
    const { ok, data } = await post("/api/non-gst/setup", setup);
    setBusy(false);
    if (!ok) {
      setSetup((s) => ({ ...s, managerPassword: "" }));
      toast.error(data.error || "Could not save");
      return;
    }
    toast.success(isSet ? "Login changed. Everyone else has been signed out." : "Login created");
    setSetup(emptySetup);
    router.replace("/non-gst");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0d1f14] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fdf3eb] text-[#b85a14]">
            {mode === "login" ? <Lock className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#0d1f14]">
              {mode === "login" ? "Billing Desk" : isSet ? "Change Billing Desk Login" : "Create Billing Desk Login"}
            </h1>
            <p className="text-xs text-[#5c665e]">
              {mode === "login"
                ? "Separate login. Your staff account does not work here."
                : "Managers only. Confirm with your own staff login first."}
            </p>
          </div>
        </div>

        {mode === "login" ? (
          <form onSubmit={onLogin} className="space-y-4" autoComplete="off">
            <div className="space-y-1.5">
              <Label htmlFor="ng-email">Email</Label>
              <Input
                id="ng-email"
                type="email"
                required
                autoFocus
                value={login.email}
                onChange={(e) => setLogin({ ...login, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ng-pass">Password</Label>
              <Input
                id="ng-pass"
                type="password"
                required
                value={login.password}
                onChange={(e) => setLogin({ ...login, password: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign In"}
            </Button>
            <button
              type="button"
              className="w-full text-center text-xs text-[#b85a14] hover:underline"
              onClick={() => setMode("setup")}
            >
              Manager: change or reset this login
            </button>
          </form>
        ) : (
          <form onSubmit={onSetup} className="space-y-4" autoComplete="off">
            <fieldset className="space-y-3 rounded-lg border border-[#e5e2dc] p-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-[#465249]">
                Your manager staff login
              </legend>
              <div className="space-y-1.5">
                <Label htmlFor="ng-memail">Staff email</Label>
                <Input
                  id="ng-memail"
                  type="email"
                  required
                  value={setup.managerEmail}
                  onChange={(e) => setSetup({ ...setup, managerEmail: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ng-mpass">Staff password</Label>
                <Input
                  id="ng-mpass"
                  type="password"
                  required
                  value={setup.managerPassword}
                  onChange={(e) => setSetup({ ...setup, managerPassword: e.target.value })}
                />
              </div>
            </fieldset>
            <fieldset className="space-y-3 rounded-lg border border-[#e5e2dc] p-3">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-[#465249]">
                {isSet ? "New" : ""} Billing Desk login
              </legend>
              <div className="space-y-1.5">
                <Label htmlFor="ng-nemail">Email</Label>
                <Input
                  id="ng-nemail"
                  type="email"
                  required
                  value={setup.email}
                  onChange={(e) => setSetup({ ...setup, email: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ng-npass">Password</Label>
                <Input
                  id="ng-npass"
                  type="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                  value={setup.password}
                  onChange={(e) => setSetup({ ...setup, password: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ng-cpass">Confirm password</Label>
                <Input
                  id="ng-cpass"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={setup.confirmPassword}
                  onChange={(e) => setSetup({ ...setup, confirmPassword: e.target.value })}
                />
              </div>
              <p className="text-xs text-[#7a837c]">
                At least 8 characters, and different from your staff login. Share it only with Admin and Managers.
              </p>
            </fieldset>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Saving…" : isSet ? "Change Login" : "Create Login"}
            </Button>
            {isSet && (
              <button
                type="button"
                className="w-full text-center text-xs text-[#5c665e] hover:underline"
                onClick={() => {
                  setSetup(emptySetup);
                  setMode("login");
                }}
              >
                Back to sign in
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
