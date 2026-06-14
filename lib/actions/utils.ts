import type { ZodError } from "zod";

/** Flattens a ZodError into a { fieldPath: message } map for forms. */
export function flattenZodError(error: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}
