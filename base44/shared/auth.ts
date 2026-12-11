// Studio-only functions call this first: the caller must be a logged-in Base44 user.
// deno-lint-ignore no-explicit-any
export async function signedInUser(base44: any): Promise<{ id: string; name: string; email: string } | null> {
  try {
    const u = await base44.auth.me();
    if (!u?.id) return null;
    return { id: String(u.id), name: String(u.full_name || u.email || u.id), email: String(u.email || "") };
  } catch {
    return null;
  }
}
