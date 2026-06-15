import { Map } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { demoLoginEnabled, signIn } from "@/lib/auth";

const hasGoogle = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { callbackUrl, error } = await searchParams;
  const redirectTo = callbackUrl || "/roadmap";
  const t = await getTranslations("SignIn");

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Map className="size-5" />
          </div>
          <CardTitle className="text-xl">Roadpack</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-center text-sm text-destructive"
            >
              {error === "AccessDenied" ? t("accessDenied") : t("error")}
            </p>
          )}
          {hasGoogle && (
            <form
              action={async () => {
                "use server";
                await signIn("google", { redirectTo });
              }}
            >
              <Button type="submit" variant="outline" className="w-full">
                {t("continueWithGoogle")}
              </Button>
            </form>
          )}

          {demoLoginEnabled && (
            <form
              action={async () => {
                "use server";
                await signIn("demo", { redirectTo });
              }}
            >
              <Button type="submit" className="w-full">
                {t("continueAsDemo")}
              </Button>
            </form>
          )}

          {!hasGoogle && (
            <p className="text-center text-xs text-muted-foreground">
              {t.rich("notConfigured", {
                idCode: () => <code>AUTH_GOOGLE_ID</code>,
                secretCode: () => <code>AUTH_GOOGLE_SECRET</code>,
              })}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
