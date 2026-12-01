// Tools the in-app help agent may call: lookups of the signed-in customer's own workspace.
// The model asks for a tool by name; this code runs it with the session's workspace, never one the model names.
import { count, eq } from "drizzle-orm";
import type OpenAI from "openai";
import { db, schema } from "./db";
import { getPlan } from "./plans";
import { countProjects } from "./projects";

export const helpTools: OpenAI.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_workspace",
      description:
        "Look up the signed-in customer's own workspace: its plan, and how many projects and members it has against the plan's limits. Call it for every question that depends on the customer's own account, even if you called it earlier in the conversation. Never guess these numbers.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
];

export type HelpWorkspace = { id: string; name: string; role: string; plan: string };

/** Runs one tool for the signed-in customer's workspace and returns its result as JSON text for the model. */
export async function runHelpTool(name: string, workspace: HelpWorkspace): Promise<string> {
  if (name !== "get_workspace") return JSON.stringify({ error: `There is no tool called ${name}.` });

  const plan = getPlan(workspace.plan);
  const [projects, [{ members }]] = await Promise.all([
    countProjects(workspace.id),
    db.select({ members: count() }).from(schema.member).where(eq(schema.member.organizationId, workspace.id)),
  ]);
  return JSON.stringify({
    workspace: workspace.name,
    yourRole: workspace.role,
    plan: plan.name,
    projects: { used: projects, limit: plan.limits.projects ?? "unlimited" },
    members: { used: members, limit: plan.limits.members ?? "unlimited" },
  });
}
