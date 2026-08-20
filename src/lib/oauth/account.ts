/** Compatibility adapter for OAuth routes. Persistence lives in the D1 user repository. */
import {
  resolveOAuthLogin as resolveD1OAuthLogin,
  type OAuthIdentity as D1OAuthIdentity,
  type OAuthProvider,
  type ResolvedOAuthUser,
} from '@/lib/user-repository';

export interface OAuthIdentity extends D1OAuthIdentity {
  /** Retained for callers that receive these fields from an OAuth provider. */
  email: string | null;
  emailVerified: boolean;
}

export interface ResolvedUser extends ResolvedOAuthUser {}

export async function resolveOAuthLogin(
  identity: OAuthIdentity,
  bindToUserId: string | null,
): Promise<ResolvedUser> {
  return resolveD1OAuthLogin(
    {
      provider: identity.provider as OAuthProvider,
      providerId: identity.providerId,
      displayName: identity.displayName,
      avatarUrl: identity.avatarUrl,
      rawProfile: identity.rawProfile,
    },
    bindToUserId,
  );
}
