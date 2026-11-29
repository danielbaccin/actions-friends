"use client";

import { FormEvent, useState } from "react";

export default function InviteForm() {
  const [name, setName] = useState("Luiza");
  const [email, setEmail] = useState("lulu.lcap@gmail.com");
  const [role, setRole] = useState<"owner" | "admin">("owner");
  const [inviteUrl, setInviteUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setInviteUrl("");
    setCopied(false);
    setLoading(true);
    try {
      const response = await fetch("/api/admin/invites", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível gerar o convite.");
        return;
      }
      setInviteUrl(result.data.inviteUrl);
      setExpiresAt(new Date(result.data.expiresAt).toLocaleString("pt-BR"));
    } catch {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione e copie o link.");
    }
  }

  return (
    <section className="form-section">
      <div className="form-section-heading">
        <span>01</span>
        <div><h2>Novo convite</h2><p>Confira os dados antes de gerar o link individual.</p></div>
      </div>
      <form className="action-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>Nome<input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>E-mail<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Perfil<select value={role} onChange={(event) => setRole(event.target.value as "owner" | "admin")}><option value="owner">Owner — acesso completo</option><option value="admin">Administrador</option></select></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="primary-link-button" type="submit" disabled={loading}>
            {loading ? "Gerando convite..." : "Gerar convite"}
          </button>
        </div>
      </form>
      {inviteUrl && (
        <div className="next-step-panel">
          <div>
            <p className="eyebrow">CONVITE GERADO</p>
            <h2>Envie este link para {name}</h2>
            <p>Destinatário: {email} · Perfil: {role === "owner" ? "Owner" : "Administrador"}</p>
            <p>Válido até: {expiresAt}. O link perde a validade depois do primeiro uso.</p>
            <label className="field-full">Link de convite<input readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} /></label>
            <button className="secondary-link-button" type="button" onClick={copyInvite}>
              {copied ? "Link copiado" : "Copiar link"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
