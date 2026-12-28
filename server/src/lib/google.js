import { OAuth2Client } from 'google-auth-library';

/**
 * Build a verifier for Google ID tokens. Checks signature, expiry and audience,
 * and requires a verified email. Returns { googleId, email, name } or null.
 */
export function createGoogleVerifier(clientId) {
  const client = new OAuth2Client(clientId);
  return async function verifyGoogleCredential(credential) {
    try {
      const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email || p.email_verified !== true) return null;
      return { googleId: p.sub, email: p.email.toLowerCase(), name: p.name ?? '' };
    } catch {
      return null;
    }
  };
}
