// Runtime twin of identity.dev.ts for bundlers that resolve the .js import from identity.ts.
// Edit identity.dev.ts for intent; keep this object in sync for local simulated viewer.

export const DEV_VIEWER = {
  sub: "user:dev",
  email: "dev@example.com",
  name: "Dev Viewer",
  teamId: 1,
  teamRole: "admin",
};
