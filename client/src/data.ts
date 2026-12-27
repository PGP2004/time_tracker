// All server state: the typed RPC client, the queries and their
// cache keys, and the mutations. Components get data and actions
// from these hooks and never touch the client or cache directly.

import { useCallback, useMemo } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { z } from "zod";
// Type-only, so no server code (bun:sqlite etc.) reaches the bundle.
import type { Actions, Entry } from "../../server/actions";
import {
  DEFAULT_CATEGORIES,
  categoryColor,
  type SwatchColor,
} from "../../shared/categories";

export type { Entry };

// `api.someAction(args)` POSTs `{ action, args }` to /actions and
// resolves with the action's result, typed from server/actions.ts,
// or throws an Error carrying the server's `message`.
type Api = {
  [K in keyof Actions]: (
    args: z.input<Actions[K]["input"]>,
  ) => Promise<ReturnType<Actions[K]["run"]>>;
};

async function call(action: string, args: unknown): Promise<unknown> {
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
  return body;
}

const api = new Proxy({} as Api, {
  get: (_target, action) => (args: unknown) => call(String(action), args),
});

const keys = {
  entries: ["entries"],
  colors: ["categoryColors"],
  categoryState: ["categoryState"],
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
    queryFn: () => api.listEntries({}),
  });
  const entries = useMemo(() => query.data?.entries ?? [], [query.data]);
  return { entries, error: query.error, refetch: query.refetch };
}

/** Resolves a category's color: the user's settings choice, else the default. */
export function useColorFor(): (category: string) => string {
  const { data } = useQuery({
    queryKey: keys.colors,
    queryFn: () => api.listCategoryColors({}),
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

/**
 * Activity types on offer: defaults, custom ones already used in the
 * log (most recently used first), and types added in settings —
 * minus any deleted in settings. Deleting only hides a type; its
 * hours stay. The first-seen spelling wins dedupe so colors and
 * entries keep lining up.
 */
export function useCategories(entries: Entry[]): string[] {
  const { data } = useQuery({
    queryKey: keys.categoryState,
    queryFn: () => api.listCategoryState({}),
  });
  return useMemo(() => {
    const states = data?.states ?? [];
    const hidden = new Set(
      states.filter((s) => s.state === "hidden").map((s) => s.category.toLowerCase()),
    );
    const added = states.filter((s) => s.state === "added").map((s) => s.category);
    const defaults: readonly string[] = DEFAULT_CATEGORIES;
    const custom: string[] = [];
    for (const e of entries) {
      if (!defaults.includes(e.category) && !custom.includes(e.category)) {
        custom.push(e.category);
      }
    }
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const name of [...defaults, ...custom.slice(0, 10), ...added]) {
      const key = name.toLowerCase();
      if (seen.has(key) || hidden.has(key)) continue;
      seen.add(key);
      merged.push(name);
    }
    return merged;
  }, [entries, data]);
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
  return useMutation({
    mutationFn: (vars: SetSlotsVars) => api.setSlots(vars),
    ...optimistic<EntriesData, SetSlotsVars>(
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
    ),
  });
}

type SetColorVars = { category: string; color: SwatchColor };

export function useSetCategoryColor(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: SetColorVars) => api.setCategoryColor(vars),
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
    mutationFn: (category: string) => api.addCategory({ category }),
    onSuccess: handlers.onSuccess,
    onError: (err) => handlers.onError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.categoryState }),
  });
}

export function useDeleteCategory(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (category: string) => api.deleteCategory({ category }),
    onError: (err) => onError(err.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.categoryState }),
  });
}
