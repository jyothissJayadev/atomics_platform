export const policyVersion = "2026-12-20";
export const aiAuthorized = (connection) =>
  connection?.aiAuthorization?.version === policyVersion &&
  connection.aiAuthorization.provider === "Anthropic" &&
  Boolean(connection.aiAuthorization.at && connection.aiAuthorization.by) &&
  !connection.aiAuthorization.revokedAt;

export function revokeAI(connection) {
  connection.agentEnabled = false;
  if (connection.aiAuthorization?.at && !connection.aiAuthorization.revokedAt) {
    connection.aiAuthorization.revokedAt = new Date();
  }
}
