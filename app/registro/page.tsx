import type { Metadata } from "next";
import AccountShell from "@/components/AccountShell";
import AuthForm from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Crear cuenta",
  robots: { index: false, follow: false },
};
export default function RegisterPage() {
  return (
    <AccountShell>
      <AuthForm mode="register" />
    </AccountShell>
  );
}
