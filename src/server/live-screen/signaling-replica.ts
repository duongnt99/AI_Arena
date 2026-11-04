import os from "node:os";

/** Stable id for logs and WS `connected` payload (HOSTNAME in Docker, or INSTANCE_ID override). */
export function getSignalingReplicaId(): string {
  const fromEnv = process.env.INSTANCE_ID?.trim() || process.env.HOSTNAME?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : os.hostname();
}
