"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function InviteAcceptForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!token) {
      setError("Link de convite inválido. Solicite um novo convite ao Owner.");
      return;
    }
    if (password.length < 12) {
      setError("A senha deve ter pelo menos 12 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/admin/auth/accept-invite", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível ativar o acesso.");
        return;
      }
      router.replace("/login?invite=accepted");
    } catch {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <label htmlFor="new-password">Nova senha</label>
      <input
        id="new-password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={256}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />
      <label htmlFor="confirm-password">Confirme a senha</label>
      <input
        id="confirm-password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={256}
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        required
      />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={loading || !token}>
        {loading ? "Ativando acesso..." : "Criar senha e ativar acesso"}
      </button>
    </form>
  );
}
