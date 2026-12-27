// The hosted version (one account per person, data in Supabase) vs.
// your own server (`bun run dev`). Which one a build is comes from
// client/build.mjs: `--hosted` bakes in the Supabase project's URL and
// public key, which are safe to ship — row level security, not the
// key, keeps each person's log private.

import { createClient } from "@supabase/supabase-js";
import { makeActions } from "../../shared/actions";
import { supabaseStore } from "./supabaseStore";

export const HOSTED = process.env.TIME_LOG_BACKEND === "hosted";

/** The Supabase client (sign-in state lives here), in the hosted build. */
export const supabase = HOSTED
  ? createClient(process.env.SUPABASE_URL ?? "", process.env.SUPABASE_ANON_KEY ?? "")
  : null;

/** The actions, run right here in the browser, in the hosted build. */
export const hostedActions = supabase ? makeActions(supabaseStore(supabase)) : null;
