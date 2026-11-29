import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandName } from "@/components/brand/logo";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteButton } from "./accept-button";

export const metadata: Metadata = { title: "Join a team", robots: { index: false } };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const t = await getTranslations("invite");
  const user = await getUser();
  const valid = /^[0-9a-f]{48}$/.test(token);

  let body: React.ReactNode;
  if (!valid) {
    body = <Alert variant="destructive">{t("invalid")}</Alert>;
  } else if (!user) {
    body = (
      <div className="grid gap-4">
        <p>{t("signInFirst")}</p>
        <Link
          href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
          className={buttonVariants({ size: "lg" })}
        >
          {t("signIn")}
        </Link>
      </div>
    );
  } else {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_invite", { p_token: token });
    const invite = data?.[0];
    if (!invite) {
      body = <Alert variant="destructive">{t("invalid")}</Alert>;
    } else if (invite.status !== "pending") {
      body = (
        <div className="grid gap-4">
          <Alert variant="destructive">{t(`status.${invite.status}`)}</Alert>
          <Link href="/app" className={buttonVariants({ variant: "outline" })}>
            {t("goToApp")}
          </Link>
        </div>
      );
    } else if (invite.email !== (user.email ?? "").toLowerCase()) {
      body = (
        <div className="grid gap-4">
          <Alert variant="destructive">
            {t("wrongEmail", { invited: invite.email, current: user.email ?? "" })}
          </Alert>
          <form action="/auth/signout" method="post">
            <button type="submit" className={buttonVariants({ variant: "outline" })}>
              {t("switchAccount")}
            </button>
          </form>
        </div>
      );
    } else {
      body = (
        <div className="grid gap-4">
          <p>{t("join", { business: invite.business_name })}</p>
          <AcceptInviteButton token={token} />
        </div>
      );
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <BrandName className="justify-center" />
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>{body}</CardContent>
      </Card>
    </main>
  );
}
