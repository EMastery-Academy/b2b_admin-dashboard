import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import { crmKeys } from "@/lib/api/crm";
import { settings, settingsKeys, type SettingEntry } from "@/lib/api/settings";
import { useCan } from "@/lib/auth/store";

/**
 * On/off switches of the built-in marketing automations, through the runtime settings store
 * (`/admin/settings/integrations`): `CRM_MARKETING_AUTOMATIONS_ENABLED` (all of them) and the
 * `CRM_MARKETING_AUTOMATIONS` allowlist ("all" or keys). Both apply live in the API and the worker.
 * `CRM_ENABLED` is shown, never switched here: it starts every journey (cutover).
 * The B2C backend keeps settings in env only (store off → 404): switches are read-only there.
 */

const ALLOWLIST = "CRM_MARKETING_AUTOMATIONS";
const MASTER = "CRM_MARKETING_AUTOMATIONS_ENABLED";
const CRM = "CRM_ENABLED";

function find(entries: SettingEntry[], key: string): SettingEntry | undefined {
  return entries.find((e) => e.key === key);
}

function parseAllowlist(value: unknown): Set<string> | "all" {
  const keys = String(value ?? "")
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  return keys.includes("all") ? "all" : new Set(keys);
}

export type AutomationSwitches = {
  /** The store answers and this person may edit settings. */
  editable: boolean;
  /** Why switches can't change, for a hint. */
  readOnlyReason: "store_off" | "no_permission" | null;
  crmEnabled: boolean | null;
  masterEnabled: boolean | null;
  allowed: (key: string) => boolean;
  setAutomation: (key: string, on: boolean, allKeys: string[]) => Promise<void>;
  setMaster: (on: boolean) => Promise<void>;
  pending: boolean;
  error: unknown;
};

export function useAutomationSwitches(): AutomationSwitches {
  const client = useQueryClient();
  const canEdit = useCan("settings.edit");
  const overview = useQuery({ queryKey: settingsKeys.overview, queryFn: settings.overview, retry: false, refetchOnWindowFocus: false });
  const entries = overview.data?.groups.flatMap((g) => g.entries) ?? [];
  const storeOff = overview.error instanceof ApiError && overview.error.status === 404;
  const storeUp = Boolean(overview.data?.store.enabled);
  const allowlist = parseAllowlist(find(entries, ALLOWLIST)?.value);

  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) => settings.update(values),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: settingsKeys.overview });
      void client.invalidateQueries({ queryKey: crmKeys.automations });
    },
  });

  const bool = (key: string) => {
    const v = find(entries, key)?.value;
    return v === undefined ? null : v === true || String(v).toLowerCase() === "true";
  };

  return {
    editable: canEdit && storeUp && !storeOff,
    readOnlyReason: storeOff || (overview.data && !storeUp) ? "store_off" : !canEdit ? "no_permission" : null,
    crmEnabled: bool(CRM),
    masterEnabled: bool(MASTER),
    allowed: (key) => allowlist === "all" || allowlist.has(key),
    setAutomation: async (key, on, allKeys) => {
      const current = allowlist === "all" ? new Set(allKeys) : new Set(allowlist);
      if (on) current.add(key);
      else current.delete(key);
      const next = allKeys.every((k) => current.has(k)) ? "all" : allKeys.filter((k) => current.has(k)).join(",");
      await save.mutateAsync({ [ALLOWLIST]: next });
    },
    setMaster: async (on) => {
      await save.mutateAsync({ [MASTER]: on });
    },
    pending: save.isPending,
    error: save.error,
  };
}
