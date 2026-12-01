# Rota Planner help

Upload this file to the Light Cloud AI agent as data. The agent answers customers from it.

## Getting started
- Sign up at the app's home page with your email and a password, or with GitHub or Google when the buttons are shown.
- After the first sign-up you create a workspace. A workspace is your team: its projects, members, API keys and plan belong to it.
- You can belong to several workspaces. Switch between them with the workspace switcher at the top of the sidebar.

## Projects
- Projects are listed under Projects in the sidebar. Create one with "Create a project", or through the REST API.
- Owners, admins and members can create and edit projects. Only owners and admins can delete them.

## Members and roles
- Invite people under Settings, Members, "Invite people". Invitation links work for 7 days; copy a pending link to send it again.
- Roles: owner (everything, including the plan and deleting the workspace), admin (projects, members, API keys, workspace settings), member (read and edit projects).
- Only owners and admins can invite people or change roles.
- To leave a workspace: Settings, Workspace, "Leave workspace". You need a new invitation to come back.

## Plans and limits
- Free: $0, 3 projects, up to 3 members, REST API access. No card needed.
- Pro: $19 a month, 50 projects, up to 10 members, REST API access, email support.
- Business: $49 a month, unlimited projects, up to 50 members, REST API access, priority support.
- Over a limit, the app says so and asks you to upgrade or remove something first.

## Billing
- Only the workspace owner can change the plan, under Settings, Billing.
- Payments are handled by Stripe. "Manage billing in Stripe" opens the Stripe page for invoices, the card and cancelling.
- The plan changes as soon as Stripe confirms the payment.
- Refunds are decided by the team, by email, within 2 working days.

## API keys and the REST API
- Owners and admins create keys under Settings, API keys, "Create a key". The key is shown once: copy it then.
- Send it as `Authorization: Bearer <key>`.
- `GET /api/v1/projects` lists the workspace's projects. `POST /api/v1/projects` with `{"name": "..."}` creates one, and answers 402 when the plan limit is reached.

## Your account
- Settings, Account: change your name, email and password. Changing the password signs you out on every other device.
- Forgot your password: use "Forgot password" on the sign-in page to get a reset link by email.
- "Delete account" removes your account and any workspace where you are the only member. It cannot be undone.

## Contact
- Email support@rotaplanner.example. The team answers within 2 working days, Monday to Friday.
