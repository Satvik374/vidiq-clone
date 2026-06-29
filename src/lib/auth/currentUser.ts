import { prisma } from '@/lib/db';
import { getSessionUserId } from './session';

export async function getCurrentUser() {
  const id = await getSessionUserId();
  return id ? prisma.user.findUnique({ where: { id } }) : null;
}
