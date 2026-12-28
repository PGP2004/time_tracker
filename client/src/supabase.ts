// The Supabase project behind the app: sign-in, and the store every
// action runs against. The URL and publishable key are public by
// design — row level security (supabase/migrations), not the key, keeps
// each person's log private.

import { createClient } from "@supabase/supabase-js";
import { makeActions } from "../../shared/actions";
import { supabaseStore } from "./supabaseStore";

const SUPABASE_URL = "https://vigaugiwpfnzzrlocjru.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_YT3cSOCQmW3bsLAH15mXYg_aOF-jUWu";

/** Sign-in state lives here; Supabase remembers the session in the browser. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/** Every action, run right here in the browser for the signed-in person. */
export const actions = makeActions(supabaseStore(supabase));
