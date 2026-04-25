import {
  HELIUS_RPC_URL,
  LOTTO_MINT,
  TICKET_CHUNK,
  TOKEN_PROGRAM_ID,
  TREASURY_WALLET,
} from "@/lib/constants";

async function rpcRequest(method, params) {
  const response = await fetch(HELIUS_RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`Helius RPC returned ${response.status}.`);
  }

  const payload = await response.json();
  if (payload.error) {
    throw new Error(payload.error.message || `Helius RPC ${method} failed.`);
  }

  return payload.result;
}

export function getNextDrawAt(from = new Date()) {
  const next = new Date(from);
  next.setSeconds(0, 0);

  if (next.getMinutes() < 30) {
    next.setMinutes(30);
  } else {
    next.setHours(next.getHours() + 1, 0, 0, 0);
  }

  if (next.getTime() <= from.getTime()) {
    next.setMinutes(next.getMinutes() + 30);
  }

  return next;
}

export async function getTreasuryBalance() {
  const result = await rpcRequest("getBalance", [TREASURY_WALLET]);
  const lamports = Number(result?.value || 0);

  return {
    balance: lamports / 1e9,
    lamports,
    treasuryWallet: TREASURY_WALLET,
    updatedAt: new Date().toISOString(),
  };
}

export async function getHolderRegistry() {
  const result = await rpcRequest("getProgramAccounts", [
    TOKEN_PROGRAM_ID,
    {
      encoding: "jsonParsed",
      filters: [
        { dataSize: 165 },
        { memcmp: { offset: 0, bytes: LOTTO_MINT } },
      ],
    },
  ]);

  const holders = (result || [])
    .map((account) => ({
      wallet: account.account?.data?.parsed?.info?.owner,
      balance: account.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0,
    }))
    .filter((holder) => holder.wallet && holder.balance > 0)
    .sort((left, right) => right.balance - left.balance);

  const totalTickets = holders.reduce(
    (sum, holder) => sum + Math.floor(holder.balance / TICKET_CHUNK),
    0,
  );

  const registry = holders.map((holder, index) => {
    const tickets = Math.floor(holder.balance / TICKET_CHUNK);
    return {
      rank: index + 1,
      wallet: holder.wallet,
      balance: holder.balance,
      held: holder.balance,
      tickets,
      odds: `${(((tickets || 0) / (totalTickets || 1)) * 100).toFixed(3)}%`,
      oddsPercent: totalTickets > 0 ? (tickets / totalTickets) * 100 : 0,
    };
  });

  return {
    holders: registry,
    totalHolders: holders.length,
    totalTickets,
    summary: {
      eligibleHolders: registry.filter((holder) => holder.tickets > 0).length,
      totalHolders: holders.length,
      totalTickets,
    },
    updatedAt: new Date().toISOString(),
  };
}

export async function getEligibilityForWallet(walletAddress) {
  const result = await rpcRequest("getTokenAccountsByOwner", [
    walletAddress,
    { mint: LOTTO_MINT },
    { encoding: "jsonParsed" },
  ]);

  const balance =
    (result?.value || []).reduce((sum, item) => {
      return sum + (item.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0);
    }, 0) || 0;

  const registry = await getHolderRegistry();
  const tickets = Math.floor(balance / TICKET_CHUNK);
  const ranked = registry.holders.find((holder) => holder.wallet === walletAddress);

  return {
    wallet: walletAddress,
    balance,
    held: balance,
    tickets,
    oddsPercent: registry.totalTickets > 0 ? (tickets / registry.totalTickets) * 100 : 0,
    registryRank: ranked?.rank || null,
  };
}
