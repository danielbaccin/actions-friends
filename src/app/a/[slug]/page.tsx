import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actionResults, participants } from "@/db/schema";
import { findPublicActionBySlug } from "@/modules/actions/actions.repository";
import MarkdownContent from "@/components/markdown-content";

type PageProps = { params: Promise<{ slug: string }> };

function formatCurrency(value: string) {
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(value: Date | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Fortaleza",
  }).format(value);
}

async function getAction(slug: string) {
  const action = await findPublicActionBySlug(slug);
  if (!action || (action.status !== "active" && action.status !== "closed")) return null;

  const [result] = await db
    .select({
      winningNumber: actionResults.winningNumber,
      drawDate: actionResults.drawDate,
      drawReference: actionResults.drawReference,
      notes: actionResults.notes,
      winnerName: participants.name,
    })
    .from(actionResults)
    .innerJoin(participants, eq(actionResults.winnerParticipantId, participants.id))
    .where(eq(actionResults.actionId, action.id))
    .limit(1);

  const numberStatuses = await db
    .select({ number: actionNumbers.number, status: actionNumbers.status })
    .from(actionNumbers)
    .where(eq(actionNumbers.actionId, action.id))
    .orderBy(asc(actionNumbers.number));

  return { ...action, result: result ?? null, numberStatuses };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const action = await findPublicActionBySlug(slug);
  if (!action || (action.status !== "active" && action.status !== "closed")) {
    return { title: "Ação não encontrada | Actions Friends" };
  }
  return {
    title: `${action.name} | Actions Friends`,
    description: action.prizeDescription,
    openGraph: {
      title: action.name,
      description: action.prizeDescription,
      images: action.imageUrl ? [action.imageUrl] : [],
    },
  };
}

export default async function PublicActionPage({ params }: PageProps) {
  const { slug } = await params;
  const action = await getAction(slug);
  if (!action) notFound();

  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || requestHeaders.get("host");
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol || (host?.startsWith("localhost") ? "http" : "https");
  const publicOrigin = host ? `${protocol}://${host}` : process.env.NEXT_PUBLIC_APP_URL || "";
  const publicUrl = new URL(`/a/${action.slug}`, publicOrigin).toString();

  const soldPercent = action.numbers.total > 0
    ? Math.min(100, Math.round((action.numbers.sold / action.numbers.total) * 100))
    : 0;
  const isClosed = action.status === "closed";
  const drawDate = formatDate(action.drawDate);

  return (
    <main className="public-action-shell">
      <header className="public-brand">
        <span className="public-brand-mark">AF</span>
        <span>Actions Friends</span>
      </header>

      <article className="public-action-card">
        {action.imageUrl ? (
          <div className="public-prize-image-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="public-prize-image" src={action.imageUrl} alt={`Prêmio: ${action.prizeDescription}`} />
          </div>
        ) : null}

        <div className="public-action-content">
          <div className="public-action-status-row">
            <span className={`public-status ${isClosed ? "public-status-closed" : "public-status-active"}`}>
              {isClosed ? "Ação encerrada" : "Ação aberta"}
            </span>
            <span className="public-action-brand-label">AÇÃO ENTRE AMIGOS</span>
          </div>

          <h1>{action.name}</h1>
          <MarkdownContent className="public-prize-description public-markdown public-prize-markdown" content={action.prizeDescription} />

          {action.description ? <MarkdownContent className="public-description public-markdown" content={action.description} /> : null}

          <section className="public-price-panel">
            <span>Valor por número</span>
            <strong>{formatCurrency(action.unitPrice)}</strong>
          </section>

          <section className="public-progress-section" aria-label="Progresso das vendas">
            <div className="public-progress-heading">
              <strong>{action.numbers.sold} de {action.numbers.total}</strong>
              <span>{soldPercent}% vendidos</span>
            </div>
            <div className="public-progress-track">
              <div className="public-progress-value" style={{ width: `${soldPercent}%` }} />
            </div>
            <div className="public-number-stats">
              <span><strong>{action.numbers.available}</strong> disponíveis</span>
              <span><strong>{action.numbers.sold}</strong> vendidos</span>
            </div>
          </section>

          <section className="public-number-grid-section" aria-labelledby="public-number-grid-title">
            <div className="public-number-grid-heading">
              <div>
                <h2 id="public-number-grid-title">Cartela de números</h2>
                <p>Confira quais números já foram utilizados e quais continuam disponíveis.</p>
              </div>
              <span>{action.numberStatuses.length} números</span>
            </div>
            <div className="public-number-grid-legend" aria-label="Legenda da cartela">
              <span><i className="public-number-dot public-number-dot-available" /> Disponível</span>
              <span><i className="public-number-dot public-number-dot-sold" /> Utilizado</span>
              {action.numbers.blocked > 0 ? <span><i className="public-number-dot public-number-dot-blocked" /> Bloqueado</span> : null}
            </div>
            <div className="public-number-grid" aria-label="Cartela pública de números">
              {action.numberStatuses.map(({ number, status }) => {
                const statusLabel = status === "sold" ? "utilizado" : status === "blocked" ? "bloqueado" : "disponível";
                const paddedNumber = String(number).padStart(2, "0");
                return (
                  <span
                    className={"public-number-cell public-number-cell-" + status}
                    key={number}
                    aria-label={"Número " + paddedNumber + ": " + statusLabel}
                    title={"Número " + paddedNumber + ": " + statusLabel}
                  >
                    {paddedNumber}
                  </span>
                );
              })}
            </div>
          </section>

          {drawDate ? (
            <section className="public-info-row">
              <span>Data prevista do sorteio</span>
              <strong>{drawDate}</strong>
            </section>
          ) : null}

          {isClosed ? (
            <section className="public-result-panel">
              <span className="public-result-kicker">RESULTADO DA AÇÃO</span>
              {action.result ? (
                <>
                  <strong className="public-winning-number">{String(action.result.winningNumber).padStart(2, "0")}</strong>
                  <span className="public-winner-name">Pessoa ganhadora: {action.result.winnerName}</span>
                  <span className="public-result-date">Resultado registrado em {formatDate(action.result.drawDate)}</span>
                  {action.result.drawReference ? <p>{action.result.drawReference}</p> : null}
                  {action.result.notes ? <p>{action.result.notes}</p> : null}
                </>
              ) : (
                <p>A ação foi encerrada. O resultado será divulgado em breve.</p>
              )}
            </section>
          ) : (
            <section className="public-payment-panel">
              <h2>Como participar</h2>
              <ol>
                <li>Entre em contato com o organizador pelo canal em que recebeu este link.</li>
                <li>Informe seu nome e a quantidade de números desejada.</li>
                <li>Realize o PIX e envie o comprovante para confirmação.</li>
              </ol>
              {action.pixKey ? (
                <div className="public-pix-box">
                  <span>Chave PIX</span>
                  <strong>{action.pixKey}</strong>
                  {action.pixHolderName ? <small>Titular: {action.pixHolderName}</small> : null}
                </div>
              ) : (
                <p className="public-payment-note">Solicite os dados de pagamento diretamente ao organizador.</p>
              )}
              <p className="public-payment-note">A participação só é confirmada após a conferência do pagamento pelo organizador.</p>
            </section>
          )}

          {action.notes ? (
            <section className="public-notes">
              <h2>Informações importantes</h2>
              <p>{action.notes}</p>
            </section>
          ) : null}
        </div>
      </article>

      <section className="public-share-section" aria-labelledby="public-share-title">
        <h2 id="public-share-title">❤️ Curtiu essa iniciativa?</h2>
        <p>Compartilhe essa boa ação com seus amigos e ajude a chegar ainda mais longe!</p>
        <a className="public-share-button" href={`https://wa.me/?text=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noreferrer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.08 0C5.5 0 .15 5.35.15 11.93c0 2.1.55 4.15 1.6 5.96L.05 24l6.26-1.64a11.9 11.9 0 0 0 5.76 1.47h.01c6.58 0 11.93-5.35 11.93-11.93 0-3.19-1.24-6.19-3.49-8.42ZM12.08 21.8h-.01a9.88 9.88 0 0 1-5.03-1.37l-.36-.21-3.72.98.99-3.63-.24-.37a9.88 9.88 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.65 0 5.14 1.03 7.01 2.9a9.84 9.84 0 0 1 2.9 7.01c0 5.46-4.44 9.9-9.92 9.9Zm5.43-7.41c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.09 4.49.71.31 1.27.5 1.7.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z"/></svg>
          Compartilhar no WhatsApp
        </a>
      </section>

      <footer className="public-footer">Organizado com Actions Friends <span>·</span> KenuiWorks</footer>
    </main>
  );
}
