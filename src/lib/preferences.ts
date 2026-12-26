import type { Json } from "@/integrations/supabase/types";

export type Preferences = { model: string; webSearch: boolean; voiceOutput: boolean };

export function readPreferences(value: Json | undefined): Preferences {
  const record = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    model: typeof record["model"] === "string" ? record["model"] : "openai/gpt-6.1-sol",
    webSearch: typeof record["webSearch"] === "boolean" ? record["webSearch"] : true,
    voiceOutput: typeof record["voiceOutput"] === "boolean" ? record["voiceOutput"] : false,
  };
}
