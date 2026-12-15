"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListsManager } from "@/components/modules/settings/lists-manager";

export function SettingsClient() {
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [formState, setFormState] = React.useState({
    companyName: "Sonic Prints",
    companyEmail: "",
    companyPhone: "",
    companyAddress: "",
    gstNumber: "",
    currency: "INR",
    defaultTaxRate: 18,
    workingHoursPerDay: 8,
    defaultAnnualLeaveDays: 20,
  });

  React.useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setFormState({
            companyName: d.settings.companyName || "Sonic Prints",
            companyEmail: d.settings.companyEmail || "",
            companyPhone: d.settings.companyPhone || "",
            companyAddress: d.settings.companyAddress || "",
            gstNumber: d.settings.gstNumber || "",
            currency: d.settings.currency || "INR",
            defaultTaxRate: d.settings.defaultTaxRate ?? 18,
            workingHoursPerDay: d.settings.workingHoursPerDay ?? 8,
            defaultAnnualLeaveDays: d.settings.defaultAnnualLeaveDays ?? 20,
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formState),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save settings");
        return;
      }
      toast.success("Portal settings updated");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Organization Settings
        </h1>
        <p className="text-sm text-slate-500">
          Configure company profile, tax defaults, and HR policy parameters.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sonic Prints Profile &amp; Policies</CardTitle>
          <CardDescription>
            Changes apply across invoices, payroll calculations, and leave tracking.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-slate-500">Loading settings...</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-name">Company Name</Label>
                  <Input
                    id="set-name"
                    value={formState.companyName}
                    onChange={(e) =>
                      setFormState({ ...formState, companyName: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-email">Company Email</Label>
                  <Input
                    id="set-email"
                    type="email"
                    value={formState.companyEmail}
                    onChange={(e) =>
                      setFormState({ ...formState, companyEmail: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-phone">Company Phone</Label>
                  <Input
                    id="set-phone"
                    value={formState.companyPhone}
                    onChange={(e) =>
                      setFormState({ ...formState, companyPhone: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-gst">GST Number</Label>
                  <Input
                    id="set-gst"
                    value={formState.gstNumber}
                    onChange={(e) =>
                      setFormState({ ...formState, gstNumber: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-tax">Default Tax Rate (%)</Label>
                  <Input
                    id="set-tax"
                    type="number"
                    value={formState.defaultTaxRate}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        defaultTaxRate: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-hours">Working Hours / Day</Label>
                  <Input
                    id="set-hours"
                    type="number"
                    value={formState.workingHoursPerDay}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        workingHoursPerDay: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-addr">Company Address</Label>
                <Textarea
                  id="set-addr"
                  value={formState.companyAddress}
                  onChange={(e) =>
                    setFormState({ ...formState, companyAddress: e.target.value })
                  }
                />
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Settings"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <ListsManager />
    </div>
  );
}
