import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

type Client = PrismaClient | Prisma.TransactionClient;

export async function logActivity(
  client: Client,
  event: { projectId: string | null; actorId: string | null; type: string; summary: string },
): Promise<void> {
  await client.activityEvent.create({
    data: {
      projectId: event.projectId,
      actorId: event.actorId,
      type: event.type,
      summary: event.summary.slice(0, 300),
    },
  });
}
