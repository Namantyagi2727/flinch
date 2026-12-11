// One Base44 client for the whole app. The app id is injected at build time by `base44 build` / `base44 site deploy --build`.
import { createClient } from "@base44/sdk";

const appId = import.meta.env.VITE_BASE44_APP_ID;
export const configError = appId ? "" : "VITE_BASE44_APP_ID is not set, so the app cannot reach Base44.";
export const base44 = createClient({ appId: appId || "missing-app-id", requiresAuth: false });
export const db = base44.entities;

/** Readable message from whatever the SDK or a function threw. */
export function errorText(e) {
  const data = e?.response?.data ?? e?.data;
  if (data && typeof data === "object" && typeof data.error === "string") return data.error;
  if (typeof data === "string" && data) return data;
  if (e?.message === "Network Error" || e?.name === "TypeError") return "Can't reach the server. Check your connection and try again.";
  return e?.message || String(e);
}

/** Invoke a backend function with a CONTRACT input; returns its JSON body or throws Error(readable text). */
export async function call(name, input) {
  let res;
  try {
    res = await base44.functions.invoke(name, input);
  } catch (e) {
    const err = new Error(errorText(e));
    err.status = e?.response?.status ?? e?.status;
    err.data = e?.response?.data ?? e?.data;
    throw err;
  }
  const body = res && typeof res === "object" && "data" in res ? res.data : res;
  if (body && typeof body === "object" && typeof body.error === "string" && !("status" in body)) {
    const err = new Error(body.error);
    err.data = body;
    throw err;
  }
  return body;
}

export const pct = (x) => (typeof x === "number" && Number.isFinite(x) ? `${Math.round(x * 100)}%` : "–");
export const testerUrl = (briefId) => `${window.location.origin}${window.location.pathname}#/t/${briefId}`;
