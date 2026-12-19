import {
  formatCentsBRL,
  formatDateBR,
  type AgingBucket,
  type AgingReport,
  type CashflowReport,
} from '../services/finance'

function AgingCard({ title, bucket }: { title: string; bucket: AgingBucket }) {
  const maxVal = Math.max(
    bucket.upcomingCents,
    bucket.overdue1to15Cents,
    bucket.overdue16to30Cents,
    bucket.overdue31to60Cents,
    bucket.overdue61PlusCents,
    1,
  )
  const rows: Array<{ label: string; value: number; overdue: boolean }> = [
    { label: 'A vencer', value: bucket.upcomingCents, overdue: false },
    { label: '1–15d atraso', value: bucket.overdue1to15Cents, overdue: true },
    { label: '16–30d atraso', value: bucket.overdue16to30Cents, overdue: true },
    { label: '31–60d atraso', value: bucket.overdue31to60Cents, overdue: true },
    { label: '> 60d atraso', value: bucket.overdue61PlusCents, overdue: true },
  ]

  return (
    <article className="fin-panel">
      <div className="fin-card-top">
        <h3>{title}</h3>
        <span className="fin-badge">
          Inadimplência: {(bucket.delinquencyRateBps / 100).toFixed(2)}% ({bucket.overdueCount}/{bucket.openCount})
        </span>
      </div>
      <div className="fin-aging-bars">
        {rows.map((r) => (
          <div className="fin-aging-row" key={r.label}>
            <span>{r.label}</span>
            <div className="fin-aging-track">
              <div
                className={`fin-aging-fill ${r.overdue ? 'is-overdue' : ''}`}
                style={{ width: `${Math.round((r.value / maxVal) * 100)}%` }}
              />
            </div>
            <strong>{formatCentsBRL(r.value)}</strong>
          </div>
        ))}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--muted)' }}>
        Total em aberto: <strong>{formatCentsBRL(bucket.totalOpenCents)}</strong> · Total vencido:{' '}
        <strong>{formatCentsBRL(bucket.totalOverdueCents)}</strong>
      </p>
    </article>
  )
}

type FinanceCashflowSectionProps = {
  activeAccountsCount: number
  totalBalanceCents: number
  cashflow: CashflowReport | null
  cashflowFrom: string
  cashflowTo: string
  aging: AgingReport | null
  onCashflowFromChange: (value: string) => void
  onCashflowToChange: (value: string) => void
}

export function FinanceCashflowSection({
  activeAccountsCount,
  totalBalanceCents,
  cashflow,
  cashflowFrom,
  cashflowTo,
  aging,
  onCashflowFromChange,
  onCashflowToChange,
}: FinanceCashflowSectionProps) {
  return (
    <>
      <div className="fin-kpi-grid">
        <article className="fin-kpi-card">
          <small>Saldo Atual em Contas</small>
          <strong>{formatCentsBRL(cashflow?.summary.currentAccountsBalanceCents ?? totalBalanceCents)}</strong>
          <span>{activeAccountsCount} conta(s) ativa(s)</span>
        </article>
        <article className="fin-kpi-card is-positive">
          <small>Entradas Realizadas</small>
          <strong>{formatCentsBRL(cashflow?.summary.realizedInflowCents ?? 0)}</strong>
          <span>Previsto no período: {formatCentsBRL(cashflow?.summary.projectedInflowCents ?? 0)}</span>
        </article>
        <article className="fin-kpi-card is-negative">
          <small>Saídas Realizadas</small>
          <strong>{formatCentsBRL(cashflow?.summary.realizedOutflowCents ?? 0)}</strong>
          <span>Previsto no período: {formatCentsBRL(cashflow?.summary.projectedOutflowCents ?? 0)}</span>
        </article>
        <article
          className={`fin-kpi-card ${(cashflow?.summary.realizedNetCents ?? 0) >= 0 ? 'is-positive' : 'is-negative'}`}
        >
          <small>Resultado Realizado</small>
          <strong>{formatCentsBRL(cashflow?.summary.realizedNetCents ?? 0)}</strong>
          <span>
            Atrasados anteriores: +{formatCentsBRL(cashflow?.summary.overdueReceivablePriorCents ?? 0)} / -
            {formatCentsBRL(cashflow?.summary.overduePayablePriorCents ?? 0)}
          </span>
        </article>
      </div>

      <section className="fin-panel is-accent">
        <div className="fin-section-heading">
          <h3>Fluxo de Caixa Diário</h3>
          <div className="fin-actions-row" style={{ marginTop: 0 }}>
            <label style={{ fontSize: 12 }}>
              De{' '}
              <input
                onChange={(e) => onCashflowFromChange(e.target.value)}
                type="date"
                value={cashflowFrom}
              />
            </label>
            <label style={{ fontSize: 12 }}>
              Até{' '}
              <input
                onChange={(e) => onCashflowToChange(e.target.value)}
                type="date"
                value={cashflowTo}
              />
            </label>
          </div>
        </div>

        {cashflow && cashflow.series.length > 0 ? (
          <div className="fin-table-wrap">
            <table className="fin-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Entrada Realizada</th>
                  <th>Saída Realizada</th>
                  <th>Entrada Prevista</th>
                  <th>Saída Prevista</th>
                  <th>Saldo do Dia</th>
                </tr>
              </thead>
              <tbody>
                {cashflow.series.map((item) => (
                  <tr key={item.date}>
                    <td>{formatDateBR(item.date)}</td>
                    <td>{formatCentsBRL(item.realizedInflowCents)}</td>
                    <td>{formatCentsBRL(item.realizedOutflowCents)}</td>
                    <td>{formatCentsBRL(item.projectedInflowCents)}</td>
                    <td>{formatCentsBRL(item.projectedOutflowCents)}</td>
                    <td><strong>{formatCentsBRL(item.netCents)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: '14px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Nenhuma movimentação realizada ou prevista nesta janela.
          </p>
        )}
      </section>

      {aging && (
        <div className="fin-grid-2">
          <AgingCard bucket={aging.receivable} title="Aging — Contas a Receber" />
          <AgingCard bucket={aging.payable} title="Aging — Contas a Pagar" />
        </div>
      )}
    </>
  )
}
