// All server state: calls to the actions, the queries and their cache
// keys, and the mutations. Components get data and actions from these
// hooks and never touch the backend or cache directly.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import type { z } from "zod";
import { errorMessage, type Actions, type Entry } from "../../shared/actions";
import { categoryColor, type SwatchColor } from "../../shared/categories";
import { hostedActions, supabase } from "./hosted";

export type { Entry };

type Result<K extends keyof Actions> = Awaited<ReturnType<Actions[K]["run"]>>;

/**
 * Calls an action and resolves with its result, or throws an Error
 * with a user-facing message. Hosted builds run the action right here
 * against Supabase; otherwise it's a POST to your server's /actions.
 */
async function call<K extends keyof Actions>(
  action: K,
  args: z.input<Actions[K]["input"]>,
): Promise<Result<K>> {
  if (hostedActions) {
    const handler: { handle: (raw: unknown) => Promise<unknown> } = hostedActions[action];
    try {
      return narrow<K>(await handler.handle(args));
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }
  const res = await fetch("./actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "message" in body
        ? String(body.message)
        : `Request failed (${res.status}).`;
    throw new Error(message);
  }
  return narrow<K>(body);
}

/**
 * The one cast on the client: the value came from action `K`'s own
 * handler (directly, or as JSON from our server), so it has that
 * handler's result shape.
 */
function narrow<K extends keyof Actions>(result: unknown): Result<K> {
  return result as Result<K>;
}

const keys = {
  entries: ["entries"],
  colors: ["categoryColors"],
  categories: ["categories"],
} as const;

type EntriesData = { entries: Entry[] };
type ColorsData = { colors: { category: string; color: string }[] };

/**
 * Optimistic-update handlers for a mutation: apply `update` to the
 * cached data at once, roll back and report the server's message on
 * error, and refetch either way.
 */
function optimistic<T, V>(
  queryClient: QueryClient,
  key: readonly string[],
  update: (old: T | undefined, vars: V) => T,
  onError: (message: string) => void,
) {
  return {
    onMutate: async (vars: V) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<T>(key);
      queryClient.setQueryData<T>(key, (old) => update(old, vars));
      return { previous };
    },
    onError: (err: Error, _vars: V, context: { previous?: T } | undefined) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      onError(err.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}

export function useEntries() {
  const query = useQuery({
    queryKey: keys.entries,
    queryFn: () => call("listEntries", {}),
  });
  const entries = useMemo(() => query.data?.entries ?? [], [query.data]);
  return { entries, error: query.error, refetch: query.refetch };
}

/** Resolves a category's color: the user's settings choice, else the default. */
export function useColorFor(): (category: string) => string {
  const { data } = useQuery({
    queryKey: keys.colors,
    queryFn: () => call("listCategoryColors", {}),
  });
  const overrides = useMemo(
    () => new Map((data?.colors ?? []).map((c) => [c.category, c.color])),
    [data],
  );
  return useCallback(
    (category: string) => overrides.get(category) ?? categoryColor(category),
    [overrides],
  );
}

/** Activity types on offer, in picker order (built by the server). */
export function useCategories(): string[] {
  const { data } = useQuery({
    queryKey: keys.categories,
    queryFn: () => call("listCategories", {}),
  });
  return data?.categories ?? [];
}

type SetSlotsVars = {
  date: string;
  slots: number[];
  category: string | null;
  note: string;
};

let tempId = 0;

/** Fill (category) or clear (null) whole hours of a day, optimistically. */
export function useSetSlots(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  const handlers = optimistic<EntriesData, SetSlotsVars>(
    queryClient,
    keys.entries,
    (old, vars) => {
      const kept = (old?.entries ?? []).filter(
        (e) => !(e.date === vars.date && e.slot !== null && vars.slots.includes(e.slot)),
      );
      const category = vars.category;
      if (!category) return { entries: kept };
      const added = vars.slots.map((slot) => ({
        id: --tempId,
        date: vars.date,
        category,
        minutes: 60,
        note: vars.note,
        slot,
      }));
      return { entries: [...kept, ...added] };
    },
    onError,
  );
  return useMutation({
    mutationFn: (vars: SetSlotsVars) => call("setSlots", vars),
    ...handlers,
    // A new custom type, or a type's last hour erased, changes the list.
    onSettled: () =>
      Promise.all([
        handlers.onSettled(),
        queryClient.invalidateQueries({ queryKey: keys.categories }),
      ]),
  });
}

type SetColorVars = { category: string; color: SwatchColor };

export function useSetCategoryColor(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: SetColorVars) => call("setCategoryColor", vars),
    ...optimistic<ColorsData, SetColorVars>(
      queryClient,
      keys.colors,
      (old, vars) => ({
        colors: [
          ...(old?.colors ?? []).filter((c) => c.category !== vars.category),
          vars,
        ],
      }),
      onError,
    ),
  });
}

export function useAddCategory(handlers: {
  onSuccess: () => void;
  onError: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category: string) => call("addCategory", { category }),
    onSuccess: handlers.onSuccess,
    onError: (err) => handlers.onError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.categories }),
  });
}

export function useDeleteCategory(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category: string) => call("deleteCategory", { category }),
    onError: (err) => onError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.categories }),
  });
}

// --- Accounts (hosted build only) -------------------------------------

export type Auth =
  /** Your own server: no accounts. */
  | { status: "local" }
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; email: string };

/** Who's signed in. Supabase remembers the session in the browser. */
export function useAuth(): Auth {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!supabase) return { status: "local" };
  if (session === undefined) return { status: "loading" };
  return session
    ? { status: "signedIn", email: session.user.email ?? "" }
    : { status: "signedOut" };
}

/** Log in, or create an account; throws with a user-facing message. */
export async function signIn(mode: "login" | "signup", email: string, password: string) {
  if (!supabase) return;
  const { data, error } =
    mode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  if (!data.session) throw new Error("Check your email to confirm, then log in.");
}

/** Log out and forget the previous person's cached data. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return async () => {
    await supabase?.auth.signOut();
    queryClient.clear();
  };
}
