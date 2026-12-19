import type { Metadata } from "next";
import AccountShell from "@/components/AccountShell";
import AccountDashboard from "@/components/AccountDashboard";

export const metadata: Metadata = {
  title: "Mi boletín",
  robots: { index: false, follow: false },
};
export default function AccountPage() {
  return (
    <AccountShell>
      <AccountDashboard />
    </AccountShell>
  );
}
