import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";

export async function authClient(readOnly = false) {
  const config = supabaseConfig();
  if (!config) return;
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        if (!readOnly) values.forEach(({ name, value, options }) => store.set(name, value, options));
      },
    },
  });
}
