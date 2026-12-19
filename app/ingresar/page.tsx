import type { Metadata } from "next";
import AccountShell from "@/components/AccountShell";
import AuthForm from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Iniciar sesión",
  robots: { index: false, follow: false },
};
export default function LoginPage() {
  return (
    <AccountShell>
      <AuthForm mode="login" />
    </AccountShell>
  );
}
