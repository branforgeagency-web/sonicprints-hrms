import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Billing Desk",
  robots: { index: false, follow: false },
};

export default function NonGstLayout({ children }: { children: React.ReactNode }) {
  return children;
}
