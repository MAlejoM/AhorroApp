import type { AppPrismaClient } from '../../../infrastructure/prisma/client';
import { NotFoundError, UnauthorizedError } from '../../../shared-kernel/Errors';

export async function assertWorkspaceAccess(
  prisma: AppPrismaClient,
  userId: string,
  workspaceId: string,
) {
  const membership = await prisma.workspaceMembership.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId },
    },
    include: {
      workspace: true,
    },
  });

  if (!membership) {
    const exists = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!exists) {
      throw new NotFoundError('Workspace no encontrado', 'WORKSPACE_NOT_FOUND');
    }
    throw new UnauthorizedError('No tenes acceso a este workspace', 'WORKSPACE_ACCESS_DENIED');
  }

  return membership;
}
