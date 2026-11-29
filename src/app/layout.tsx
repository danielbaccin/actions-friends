import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Actions Friends | KenuiWorks",
  description: "Gestão simples de ações entre amigos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
