import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/auth.service";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "Entrar | Actions Friends",
};

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  // Never leave credentials in the browser address bar. Strip legacy/manual
  // query-string attempts and render a clean login URL.
  if ("email" in params || "password" in params) {
    redirect("/login");
  }

  const admin = await getCurrentAdmin();
  if (admin) redirect("/admin");

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark">AF</div>
        <p className="eyebrow">KENUIWORKS</p>
        <h1>Actions Friends</h1>
        <p className="auth-description">Entre para gerenciar suas ações, participantes e vendas.</p>
        <LoginForm />
        <p className="auth-footer">Acesso restrito a administradores autorizados.</p>
      </section>
    </main>
  );
}
