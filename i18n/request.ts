import { getRequestConfig } from "next-intl/server";

import { getUserLocale } from "./locale";

// next-intl reads this per request to resolve the active locale + its messages.
// The plugin in next.config.ts points here by default.
export default getRequestConfig(async () => {
  const locale = await getUserLocale();
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
