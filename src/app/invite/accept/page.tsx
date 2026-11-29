import type { Metadata } from "next";
import InviteAcceptForm from "./invite-accept-form";

export const metadata: Metadata = {
  title: "Aceitar convite | Actions Friends",
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark">AF</div>
        <p className="eyebrow">KENUIWORKS</p>
        <h1>Ative seu acesso</h1>
        <p className="auth-description">Crie uma senha para acessar o Actions Friends. O link é individual e pode ser usado uma única vez.</p>
        <InviteAcceptForm token={token ?? ""} />
        <p className="auth-footer">A senha deve ter pelo menos 12 caracteres.</p>
      </section>
    </main>
  );
}
