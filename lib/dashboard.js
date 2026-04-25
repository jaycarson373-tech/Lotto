import { getHolderRegistry, getNextDrawAt, getTreasuryBalance } from "@/lib/solana";

export async function getDashboardData() {
  const [registry, pool] = await Promise.all([
    getHolderRegistry(),
    getTreasuryBalance(),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    nextDrawAt: getNextDrawAt().toISOString(),
    pool,
    registry,
    latestWinners: [],
    publicRecord: [],
    stats: {
      totalHolders: registry.totalHolders,
      totalTickets: registry.totalTickets,
      totalSolPaidOut: 0,
      drawsCompleted: 0,
    },
  };
}
