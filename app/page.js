import { LottoDashboard } from "@/components/lotto-dashboard";
import { getDashboardData } from "@/lib/dashboard";
import { getNextDrawAt } from "@/lib/solana";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let initialDashboard;

  try {
    initialDashboard = await getDashboardData();
  } catch (error) {
    initialDashboard = {
      generatedAt: new Date().toISOString(),
      nextDrawAt: getNextDrawAt().toISOString(),
      pool: {
        balance: 0,
        treasuryWallet: "Geo5k2fwBCqAjLVR3j5k9BeqaEnpK7RYSezaYRZWpump",
        updatedAt: new Date().toISOString(),
      },
      registry: {
        holders: [],
        totalHolders: 0,
        totalTickets: 0,
        summary: {
          eligibleHolders: 0,
          totalHolders: 0,
          totalTickets: 0,
        },
        updatedAt: new Date().toISOString(),
      },
      latestWinners: [],
      publicRecord: [],
      stats: {
        totalHolders: 0,
        totalTickets: 0,
        totalSolPaidOut: 0,
        drawsCompleted: 0,
      },
      error: error.message || "Unable to load initial dashboard data.",
    };
  }

  return <LottoDashboard initialDashboard={initialDashboard} />;
}
