import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { actionNumbers, actionResults, participants } from "@/db/schema";
import { asc } from "drizzle-orm";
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

      <footer className="public-footer">Organizado com Actions Friends <span>·</span> KenuiWorks</footer>
    </main>
  );
}
