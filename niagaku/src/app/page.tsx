import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandName } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { getUser } from "@/lib/auth";

export default async function Home() {
  const t = await getTranslations("landing");
  const user = await getUser();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-4 py-12">
      <BrandName />
      <div className="space-y-4">
        <h1 className="text-3xl leading-tight font-bold sm:text-4xl">{t("title")}</h1>
        <p className="text-lg text-muted-foreground">{t("subtitle")}</p>
      </div>
      <ul className="space-y-2 text-base">
        <li>✅ {t("point1")}</li>
        <li>✅ {t("point2")}</li>
        <li>✅ {t("point3")}</li>
      </ul>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href={user ? "/app" : "/login"} className={buttonVariants({ size: "lg" })}>
          {user ? t("openApp") : t("getStarted")}
        </Link>
        <Link href="/b/warung-demo" className={buttonVariants({ size: "lg", variant: "outline" })}>
          {t("seeDemo")}
        </Link>
      </div>
    </main>
  );
}
