"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Clock,
  CalendarOff,
  Wallet,
  Building2,
  Printer,
  Package,
  Receipt,
  IndianRupee,
  HandCoins,
  ShoppingCart,
  Coins,
  Calculator,
  FileText,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getDefaultDashboardPath, type UserRole } from "@/lib/permissions/roles";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export interface PortalUser {
  employeeId: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

export function PortalShell({
  user,
  children,
}: {
  user: PortalUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navItems: NavItem[] = [
    {
      label: "Dashboard",
      href: getDefaultDashboardPath(user.role),
      icon: LayoutDashboard,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Employees",
      href: "/employees",
      icon: Users,
      roles: ["admin", "hr", "manager"],
    },
    {
      label: "Attendance",
      href: "/attendance",
      icon: Clock,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Leave Management",
      href: "/leave-management",
      icon: CalendarOff,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Payroll",
      href: "/payroll",
      icon: Wallet,
      roles: ["admin"],
    },
    {
      label: "Clients",
      href: "/clients",
      icon: Building2,
      roles: ["admin", "manager"],
    },
    {
      label: "Orders",
      href: "/orders",
      icon: Printer,
      roles: ["admin", "manager"],
    },
    // {
    //   label: "Products",
    //   href: "/products",
    //   icon: Tags,
    //   roles: ["admin", "hr", "manager", "employee"],
    // },
    {
      label: "Daily Sales",
      href: "/sales",
      icon: IndianRupee,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Payments",
      href: "/payments",
      icon: HandCoins,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Daily Purchases",
      href: "/purchases",
      icon: ShoppingCart,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Daily Expenses",
      href: "/daily-expenses",
      icon: Coins,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Cash Count",
      href: "/cash-count",
      icon: Calculator,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Stock",
      href: "/stock",
      icon: Package,
      roles: ["admin", "manager"],
    },
    {
      label: "Expense Claims",
      href: "/expenses",
      icon: Receipt,
      roles: ["admin", "hr", "manager", "employee"],
    },
    {
      label: "Invoices",
      href: "/invoices",
      icon: FileText,
      roles: ["admin"],
    },
    {
      label: "Reports",
      href: "/reports",
      icon: BarChart3,
      roles: ["admin"],
    },
    {
      label: "Settings",
      href: "/settings",
      icon: Settings,
      roles: ["admin"],
    },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(user.role));

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0d1f14] text-[#f3f1ec]">
      <div className="flex items-center justify-between border-b border-[#1d3827] px-4 py-4">
        <Link
          href={getDefaultDashboardPath(user.role)}
          className="flex flex-1 items-center gap-3 rounded-xl bg-white px-3 py-2 shadow-xs"
        >
          <img
            src="/images/sonic-prints-logo.png"
            alt="Sonic Prints"
            className="h-10 w-auto object-contain"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold tracking-wider text-[#0d1f14]">
              SONIC PRINTS
            </p>
            <p className="truncate text-[10px] font-medium tracking-widest text-[#b85a14]">
              HRMS PORTAL
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-2 rounded-md p-1 text-[#c5cec7] hover:text-white lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-[#b85a14] text-white shadow-xs"
                  : "text-[#d4ddd6] hover:bg-[#163020] hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#1d3827] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-[#9cb0a1]">{user.email}</p>
          </div>
          <Badge variant="default" className="shrink-0 uppercase text-[10px]">
            {user.role}
          </Badge>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#2a4a36] bg-[#13291b] px-3 py-2 text-xs font-medium text-[#f3f1ec] hover:bg-[#1a3725] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#faf9f6]">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 self-start lg:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0d1f14]/65"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#e5e2dc] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#0d1f14] hover:bg-[#f3f1ec] lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#b85a14]">
                Sonic Prints Portal
              </p>
              <p className="text-sm font-semibold text-[#0d1f14]">
                {user.department}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-[#0d1f14]">{user.name}</p>
              <p className="text-xs capitalize text-[#5c665e]">{user.role} Access</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
