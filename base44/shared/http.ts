// Small helpers shared by the Base44 handlers. Pure: no npm or base44 imports.

// deno-lint-ignore no-explicit-any
export type Rec = Record<string, any>;
export type EntityApi = {
  list: () => Promise<Rec[]>;
  filter?: (query: Rec) => Promise<Rec[]>;
  create: (data: Rec) => Promise<Rec>;
  update: (id: string, data: Rec) => Promise<Rec>;
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Parsed JSON object body, or null when the body is missing or not an object. */
export async function readBody(req: Request): Promise<Rec | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/** Records matching every key in query. */
export async function where(entity: EntityApi, query: Rec): Promise<Rec[]> {
  // filter() is not confirmed in the Base44 docs; fall back to list() + in-memory match.
  if (typeof entity.filter === "function") return await entity.filter(query);
  const all = await entity.list();
  return all.filter((r) => Object.entries(query).every(([k, v]) => r[k] === v));
}

export async function byId(entity: EntityApi, id: string): Promise<Rec | null> {
  return (await where(entity, { id }))[0] ?? null;
}

export const isId = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
