import { connection } from "next/server";
import { transitFeed } from "@/features/twin/server/tdx";

/**
 * Live train data for the Twin page. Always runs at request time (it depends
 * on the clock and on whether TDX credentials are configured), and returns
 * { mode: "simulated" } when there's no key, so the page simulates instead.
 */
export async function GET() {
  await connection();
  const feed = await transitFeed();
  return Response.json(feed, { headers: { "cache-control": "no-store" } });
}
