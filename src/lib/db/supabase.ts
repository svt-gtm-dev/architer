import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SESSION_REFRESH_BUFFER_MS = 60_000;

interface CachedAuthState {
  cacheKey: string;
  client: SupabaseClient;
  expiresAtMs: number;
}

let cachedAuthState: CachedAuthState | null = null;
let pendingSignInPromise: Promise<SupabaseClient | null> | null = null;
let pendingCacheKey: string | null = null;

function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  const userEmail = process.env.ARCHITER_SUPABASE_USER_EMAIL?.trim() || "";
  const userPassword = process.env.ARCHITER_SUPABASE_USER_PASSWORD?.trim() || "";

  return {
    url,
    serviceRoleKey,
    publishableKey,
    userEmail,
    userPassword,
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, serviceRoleKey, publishableKey, userEmail, userPassword } =
    getSupabaseEnv();
  if (!url) return false;
  if (serviceRoleKey) return true;
  return Boolean(publishableKey && userEmail && userPassword);
}

export function getStorageMode(): "supabase" | "demo" {
  return isSupabaseConfigured() ? "supabase" : "demo";
}

export async function getSupabaseServerClient(): Promise<SupabaseClient | null> {
  const { url, serviceRoleKey, publishableKey, userEmail, userPassword } =
    getSupabaseEnv();

  if (!url) return null;

  if (serviceRoleKey) {
    return createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  if (!publishableKey || !userEmail || !userPassword) {
    return null;
  }

  const currentKey = `${url}\0${publishableKey}\0${userEmail}\0${userPassword}`;

  if (
    cachedAuthState &&
    cachedAuthState.cacheKey === currentKey &&
    Date.now() + SESSION_REFRESH_BUFFER_MS < cachedAuthState.expiresAtMs
  ) {
    const { data } = await cachedAuthState.client.auth.getSession();
    if (data.session) {
      const sessionExpiresAtMs = data.session.expires_at
        ? data.session.expires_at * 1000
        : cachedAuthState.expiresAtMs;
      if (Date.now() + SESSION_REFRESH_BUFFER_MS < sessionExpiresAtMs) {
        cachedAuthState.expiresAtMs = sessionExpiresAtMs;
        return cachedAuthState.client;
      }
    }
  }

  if (pendingSignInPromise && pendingCacheKey === currentKey) {
    return pendingSignInPromise;
  }

  pendingCacheKey = currentKey;
  pendingSignInPromise = (async () => {
    const canReuseClient = cachedAuthState?.cacheKey === currentKey;
    const client = canReuseClient
      ? cachedAuthState!.client
      : createClient(url, publishableKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });

    let session = null;
    if (canReuseClient) {
      const { data: refreshed, error: refreshError } =
        await client.auth.refreshSession();
      if (!refreshError && refreshed.session) {
        session = refreshed.session;
      }
    }

    if (!session) {
      const { data, error } = await client.auth.signInWithPassword({
        email: userEmail,
        password: userPassword,
      });
      if (error || !data.session) {
        cachedAuthState = null;
        throw new Error(
          `Failed to authenticate Supabase workspace user: ${error?.message ?? "No session returned"}`
        );
      }
      session = data.session;
    }

    const expiresAtMs = session.expires_at
      ? session.expires_at * 1000
      : Date.now() + (session.expires_in ?? 3600) * 1000;

    cachedAuthState = {
      cacheKey: currentKey,
      client,
      expiresAtMs,
    };

    return client;
  })().finally(() => {
    pendingSignInPromise = null;
    pendingCacheKey = null;
  });

  return pendingSignInPromise;
}
