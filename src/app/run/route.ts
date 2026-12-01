import { timingSafeEqual } from "node:crypto";
import { count, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { askAgent } from "@/lib/help";

/** POST /run: called by Light Cloud's schedule every hour. Writes a short digest of the last hour for the team. */
export async function POST(request: Request) {
  if (!fromSchedule(request.headers.get("x-light-cloud-schedule-secret"))) {
    return Response.json({ error: "Only the schedule can call this." }, { status: 401 });
  }

  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [[users], [workspaces], [projects]] = await Promise.all([
    db.select({ n: count() }).from(schema.user).where(gte(schema.user.createdAt, since)),
    db.select({ n: count() }).from(schema.organization).where(gte(schema.organization.createdAt, since)),
    db.select({ n: count() }).from(schema.project).where(gte(schema.project.createdAt, since)),
  ]);
  const facts = `In the last hour: ${users.n} new sign-ups, ${workspaces.n} new workspaces, ${projects.n} new projects.`;

  // Nothing happened: no need to pay a model to say so.
  if (users.n + workspaces.n + projects.n === 0) return Response.json({ summary: "Quiet hour: no sign-ups, workspaces or projects." });

  const digest = await askAgent(
    [{ role: "user", content: `You are writing an internal note for the Rota Planner team, not answering a customer. In one or two short sentences, sum up this hour and say if anything needs attention. ${facts}` }],
    "hourly-digest"
  );
  console.log(JSON.stringify({ severity: "INFO", message: "Hourly digest", facts, digest }));
  // The schedule's run list shows up to 200 characters.
  return Response.json({ summary: digest.slice(0, 200) });
}

/** True when the request carries the secret Light Cloud gives the app with its schedule. */
function fromSchedule(sent: string | null): boolean {
  const secret = process.env.LC_SCHEDULE_SECRET;
  if (!secret || !sent || sent.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(sent), Buffer.from(secret));
}
