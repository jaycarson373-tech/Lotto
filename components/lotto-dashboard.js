"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import {
  LOTTO_MINT,
  REGISTRY_REFRESH_MS,
  RPC_RETRY_MS,
  TICKET_CHUNK,
  TREASURY_REFRESH_MS,
} from "@/lib/constants";
import {
  formatAddress,
  formatNumber,
  formatPercent,
  formatRelativeCountdown,
  formatSol,
  formatTimestamp,
  getCountdownParts,
  getSolscanUrl,
} from "@/lib/format";

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  return now;
}

function usePolling(endpoint, intervalMs, initialData) {
  const [data, setData] = useState(initialData || null);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    let retryTimeout;

    async function run() {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error || `Failed to load ${endpoint}`);
        }
        if (stopped) return;
        setData(payload.data);
        setError("");
      } catch (fetchError) {
        if (stopped) return;
        setError(fetchError.message || "RPC request failed.");
        retryTimeout = window.setTimeout(run, RPC_RETRY_MS);
      } finally {
        if (!stopped) {
          setLoading(false);
        }
      }
    }

    run();
    const interval = window.setInterval(run, intervalMs);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      if (retryTimeout) {
        window.clearTimeout(retryTimeout);
      }
    };
  }, [endpoint, intervalMs]);

  return { data, loading, error };
}

function SectionHeading({ eyebrow, title, subtitle }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function SkeletonRows({ rows, columns }) {
  return Array.from({ length: rows }).map((_, rowIndex) => (
    <tr key={rowIndex}>
      {Array.from({ length: columns }).map((__, columnIndex) => (
        <td key={columnIndex}>
          <span className="skeleton-line" />
        </td>
      ))}
    </tr>
  ));
}

function PoolPanel({ pool, nextDrawAt }) {
  const now = useClock();
  const countdown = getCountdownParts(nextDrawAt, now);
  const balance = pool?.balance ?? 0;

  return (
    <section className="panel pool-panel">
      <div className="pool-shell">
        <p className="eyebrow">Live Pool Display</p>
        <div className={`pool-amount ${balance <= 0 ? "pool-amount-empty" : ""}`}>
          {balance <= 0 ? "Pool grows with every trade. Be early." : formatSol(balance)}
        </div>
        <p className="pool-caption">Current prize pool pulled from the treasury wallet using Helius RPC.</p>
        <div className="countdown-grid">
          <div>
            <span>Minutes</span>
            <strong>{countdown.minutes}</strong>
          </div>
          <div>
            <span>Seconds</span>
            <strong>{countdown.seconds}</strong>
          </div>
        </div>
        <p className="next-draw">Next draw at {formatTimestamp(nextDrawAt, { timeOnly: true })}</p>
        <div className="pool-actions">
          <Link href="#winners" className="button button-gold">
            See Today&apos;s Winners
          </Link>
          <span className="ticket-note">1 ticket = {formatNumber(TICKET_CHUNK)} $LOTTO</span>
        </div>
        <div className="pool-meta">
          <span>Treasury wallet: {formatAddress(pool?.treasuryWallet)}</span>
        </div>
      </div>
    </section>
  );
}

function StatsBar({ stats }) {
  const items = [
    { label: "Total holders", value: formatNumber(stats.totalHolders) },
    { label: "Total tickets", value: formatNumber(stats.totalTickets) },
    { label: "Total SOL paid out", value: formatSol(stats.totalSolPaidOut) },
    { label: "Draws completed", value: formatNumber(stats.drawsCompleted) },
  ];

  return (
    <section className="stats-bar">
      {items.map((item) => (
        <article className="stat-chip" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </article>
      ))}
    </section>
  );
}

function EligibilityChecker() {
  const [wallet, setWallet] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const deferredWallet = useDeferredValue(wallet.trim());

  async function onSubmit(event) {
    event.preventDefault();
    if (!deferredWallet) {
      setError("Enter your Solana wallet address");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/check-wallet?wallet=${encodeURIComponent(deferredWallet)}`);
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to check wallet.");
      }
      setResult(payload.data);
    } catch (submitError) {
      setResult(null);
      setError(submitError.message || "Unable to check wallet.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="section" id="registry">
      <SectionHeading
        eyebrow="Eligibility Checker"
        title="Check Your Tickets"
        subtitle="Enter a Solana wallet and the registry will pull current $LOTTO holdings, ticket count, odds, and ranking."
      />
      <div className="checker-panel panel">
        <form className="checker-form" onSubmit={onSubmit}>
          <input
            type="text"
            value={wallet}
            onChange={(event) => setWallet(event.target.value)}
            placeholder="Enter your Solana wallet address"
          />
          <button className="button button-red" type="submit" disabled={loading}>
            {loading ? "Checking..." : "Check My Tickets"}
          </button>
        </form>
        {error ? <p className="error-banner">{error}</p> : null}
        {result ? (
          <div className="checker-grid">
            <article><span>$LOTTO held</span><strong>{formatNumber(result.balance)}</strong></article>
            <article><span>Number of tickets</span><strong>{formatNumber(result.tickets)}</strong></article>
            <article><span>Odds percentage</span><strong>{formatPercent(result.oddsPercent)}</strong></article>
            <article><span>Registry rank</span><strong>{result.registryRank ? `#${result.registryRank}` : "Unranked"}</strong></article>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function RegistryTable({ registry, loading, error }) {
  const now = useClock();
  const updatedAt = registry?.updatedAt ? new Date(registry.updatedAt).getTime() : now;
  const secondsAgo = Math.max(0, Math.floor((now - updatedAt) / 1000));

  return (
    <section className="section">
      <SectionHeading
        eyebrow="Registry"
        title="Current Ticket Registry"
        subtitle={`${formatNumber(registry?.summary?.eligibleHolders ?? 0)} eligible | ${formatNumber(registry?.totalTickets ?? 0)} total tickets | refreshes every 30 seconds`}
      />
      <div className="table-shell panel">
        <div className="table-meta">
          <span>Sorted by holdings descending.</span>
          <span>{loading ? "Fetching holders..." : error ? "RPC error — retrying..." : "Live registry online."}</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Address</th>
                <th>$LOTTO Held</th>
                <th>Tickets</th>
                <th>Win Odds %</th>
              </tr>
            </thead>
            <tbody>
              {loading && !registry?.holders?.length ? <SkeletonRows rows={6} columns={5} /> : null}
              {!loading && !registry?.holders?.length ? (
                <tr><td colSpan={5} className="empty-cell">{error ? "RPC error — retrying..." : "No eligible holders yet."}</td></tr>
              ) : null}
              {registry?.holders?.map((holder) => (
                <tr key={holder.wallet}>
                  <td>{holder.rank}</td>
                  <td>{formatAddress(holder.wallet)}</td>
                  <td>{formatNumber(holder.balance)}</td>
                  <td>{formatNumber(holder.tickets)}</td>
                  <td>{holder.odds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="table-updated">Last updated {secondsAgo} seconds ago</p>
    </section>
  );
}

export function LottoDashboard({ initialDashboard }) {
  const holders = usePolling("/api/holders", REGISTRY_REFRESH_MS, initialDashboard.registry);
  const treasury = usePolling("/api/treasury", TREASURY_REFRESH_MS, initialDashboard.pool);
  const data = initialDashboard;
  const stats = {
    totalHolders: holders.data?.totalHolders ?? data.stats.totalHolders,
    totalTickets: holders.data?.totalTickets ?? data.stats.totalTickets,
    totalSolPaidOut: data.stats.totalSolPaidOut,
    drawsCompleted: data.stats.drawsCompleted,
  };

  return (
    <main className="lotto-page">
      <div className="ticker-wrap">
        <div className="ticker-track">
          <span>PROGRAM STATUS: ACTIVE | DRAWS EVERY 30 MINUTES | FUNDED BY CREATOR FEES | RECIPIENT SELECTION VIA ON-CHAIN RANDOMNESS | VERIFIED ON SOLANA | NO FORMS | NO FILING | JUST WINNERS</span>
          <span>PROGRAM STATUS: ACTIVE | DRAWS EVERY 30 MINUTES | FUNDED BY CREATOR FEES | RECIPIENT SELECTION VIA ON-CHAIN RANDOMNESS | VERIFIED ON SOLANA | NO FORMS | NO FILING | JUST WINNERS</span>
        </div>
      </div>

      <header className="site-header">
        <Link href="#" className="logo">$LOTTO</Link>
        <nav>
          <Link href="#registry">Registry</Link>
          <Link href="#how-it-works">How It Works</Link>
          <Link href="#winners">Winners</Link>
          <Link href="#record">Public Record</Link>
        </nav>
        <a className="button button-gold" href={`https://pump.fun/coin/${LOTTO_MINT}`} target="_blank" rel="noreferrer">Buy $LOTTO</a>
      </header>

      <section className="page-shell">
        <section className="hero">
          <div className="hero-copy">
            <div className="status-badge"><span className="pulse-dot" />Program Status: ACTIVE</div>
            <h1>No Forms. No Filing. Just Winners.</h1>
            <p>The $LOTTO program randomly selects holders every 30 minutes. Creator fees fund the prize pool. On-chain randomness picks the winner. SOL paid directly to your wallet.</p>
            <div className="feature-badges">
              <span>On-chain VRF</span>
              <span>Draws every 30 min</span>
              <span>Paid in SOL</span>
              <span>No sign-in required</span>
            </div>
            <div className="hero-actions">
              <Link href="#winners" className="button button-gold">See Latest Winners</Link>
              <div className="hero-timer">Next draw in {formatRelativeCountdown(data.nextDrawAt)}</div>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="lottery-ball ball-07">07</div>
            <div className="lottery-ball ball-18">18</div>
            <div className="lottery-ball ball-30">30</div>
            <div className="lottery-ball ball-77">77</div>
            <div className="terminal-grid" />
          </div>
        </section>

        <PoolPanel pool={treasury.data || data.pool} nextDrawAt={data.nextDrawAt} />
        <StatsBar stats={stats} />

        <section className="section" id="how-it-works">
          <SectionHeading
            eyebrow="How It Works"
            title="A transparent lottery program built around holder snapshots and verifiable outcomes."
            subtitle="Creator fees fund the prize pool, tickets are derived from wallet balance, and every draw leaves a public audit trail."
          />
          <div className="steps-grid">
            <article className="step-card"><h3>Step 1 - Hold $LOTTO</h3><p>Every 10,000 $LOTTO in your wallet = 1 ticket. More tokens = better odds. No staking, no lockup.</p></article>
            <article className="step-card"><h3>Step 2 - Fees Accrue</h3><p>Creator fees from every $LOTTO trade flow into the prize pool. Watch it grow live.</p></article>
            <article className="step-card"><h3>Step 3 - On-Chain Draw</h3><p>Every 30 minutes an on-chain random number is generated. That number mod total tickets = the winning ticket.</p></article>
            <article className="step-card"><h3>Step 4 - You Win</h3><p>SOL sent directly to the winner&apos;s wallet in one transaction. Verifiable on Solscan.</p></article>
          </div>
        </section>

        <EligibilityChecker />
        <RegistryTable registry={holders.data || data.registry} loading={holders.loading} error={holders.error} />

        <section className="section" id="winners">
          <SectionHeading eyebrow="Winners" title="Latest Winners" subtitle="Real holders. Real SOL. Every draw verified on-chain." />
          <div className="panel winners-panel">
            <div className="table-scroll">
              <table>
                <thead><tr><th>Date</th><th>Wallet</th><th>Amount SOL</th><th>Transaction</th></tr></thead>
                <tbody><tr><td colSpan={4} className="empty-cell">No winners yet. First draw runs in {formatRelativeCountdown(data.nextDrawAt)}. Good luck.</td></tr></tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="section" id="record">
          <div className="section-heading split">
            <div>
              <p className="eyebrow">Public Record</p>
              <h2>Every draw is logged, linkable, and independently verifiable.</h2>
              <p>Each record includes winner mapping, placeholder VRF hooks, and payout references for full manual verification.</p>
            </div>
            <a className="button button-outline" href="#">Download raw data</a>
          </div>
          <div className="table-shell panel">
            <div className="table-scroll">
              <table>
                <thead><tr><th>Draw #</th><th>Date</th><th>Winner wallet</th><th>Amount SOL</th><th>VRF request tx</th><th>VRF fulfillment tx</th><th>Payout tx</th></tr></thead>
                <tbody><tr><td colSpan={7} className="empty-cell">Public record will populate after the first draw is logged.</td></tr></tbody>
              </table>
            </div>
          </div>
        </section>
      </section>

      <footer className="site-footer">
        <div>
          <div className="logo">$LOTTO</div>
          <p>Every draw is verifiable on-chain.</p>
        </div>
        <div className="footer-links">
          <a href="https://x.com" target="_blank" rel="noreferrer">X</a>
          <a href="https://t.me" target="_blank" rel="noreferrer">Telegram</a>
          <a href={getSolscanUrl("account", LOTTO_MINT)} target="_blank" rel="noreferrer">Solscan</a>
        </div>
        <div className="footer-meta">
          <p>CA: {LOTTO_MINT}</p>
          <p>(c) 2026 $LOTTO | NFA | DYOR | On-chain lottery. Not affiliated with any government lottery program.</p>
        </div>
      </footer>
    </main>
  );
}
