import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

function clearSupabaseEnv() {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.ARCHITER_SUPABASE_USER_EMAIL;
  delete process.env.ARCHITER_SUPABASE_USER_PASSWORD;
}

describe("Supabase Server Client & Configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    clearSupabaseEnv();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("reports configured only with service role key OR publishable key + member credentials", async () => {
    const mod = await import("@/lib/db/supabase");

    expect(mod.isSupabaseConfigured()).toBe(false);
    expect(mod.getStorageMode()).toBe("demo");
    expect(await mod.getSupabaseServerClient()).toBeNull();

    // Publishable key alone without workspace member credentials is NOT configured
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    expect(mod.isSupabaseConfigured()).toBe(false);
    expect(await mod.getSupabaseServerClient()).toBeNull();

    // Adding member email + password enables Supabase mode
    process.env.ARCHITER_SUPABASE_USER_EMAIL = "member@architer.dev";
    process.env.ARCHITER_SUPABASE_USER_PASSWORD = "secret";
    expect(mod.isSupabaseConfigured()).toBe(true);
    expect(mod.getStorageMode()).toBe("supabase");

    // Service role key alone also enables Supabase mode
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.ARCHITER_SUPABASE_USER_EMAIL;
    delete process.env.ARCHITER_SUPABASE_USER_PASSWORD;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test";
    expect(mod.isSupabaseConfigured()).toBe(true);
  });

  it("coalesces concurrent sign-in calls and refreshes within 60s of expiry", async () => {
    let nowSeconds = 1_700_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => nowSeconds * 1000);

    const getSession = vi.fn().mockImplementation(async () => ({
      data: {
        session: {
          access_token: "tok",
          expires_at: nowSeconds + 120,
        },
      },
      error: null,
    }));

    const signInWithPassword = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return {
        data: {
          session: {
            access_token: "tok_1",
            expires_at: nowSeconds + 120,
          },
          user: { id: "user-1" },
        },
        error: null,
      };
    });

    const refreshSession = vi.fn().mockImplementation(async () => ({
      data: {
        session: {
          access_token: "tok_refreshed",
          expires_at: nowSeconds + 3600,
        },
      },
      error: null,
    }));

    const fakeClient = {
      auth: {
        getSession,
        signInWithPassword,
        refreshSession,
      },
    };

    const createClient = vi.fn().mockReturnValue(fakeClient);
    vi.doMock("@supabase/supabase-js", () => ({
      createClient,
    }));

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.ARCHITER_SUPABASE_USER_EMAIL = "member@architer.dev";
    process.env.ARCHITER_SUPABASE_USER_PASSWORD = "secret";

    const { getSupabaseServerClient } = await import("@/lib/db/supabase");

    // 5 concurrent callers share a single signInWithPassword call
    const clients = await Promise.all([
      getSupabaseServerClient(),
      getSupabaseServerClient(),
      getSupabaseServerClient(),
      getSupabaseServerClient(),
      getSupabaseServerClient(),
    ]);

    expect(createClient).toHaveBeenCalledTimes(1);
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "member@architer.dev",
      password: "secret",
    });
    for (const c of clients) {
      expect(c).toBe(fakeClient);
    }

    // Subsequent call within valid window reuses cached client without sign-in/refresh
    await getSupabaseServerClient();
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
    expect(refreshSession).toHaveBeenCalledTimes(0);

    // Advance time so session expires within 60s (120 - 80 = 40s left)
    nowSeconds += 80;
    await getSupabaseServerClient();
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
  });
});
