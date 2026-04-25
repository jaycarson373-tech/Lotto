import { NextResponse } from "next/server";
import { getTreasuryBalance } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getTreasuryBalance();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "Unable to load treasury." },
      { status: 500 },
    );
  }
}
