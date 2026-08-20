import { ok, err, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { getUserProfile } from '@/lib/user-repository';

export async function GET() {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const user = await getUserProfile(access.user.id);
    if (!user) return err('NOT_FOUND', '账户异常', 404);
    return ok({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      role: user.role,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      counts: user.counts,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
