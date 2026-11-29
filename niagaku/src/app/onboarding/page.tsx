import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandName } from "@/components/brand/logo";
import { requireUser } from "@/lib/auth";
import { OnboardingWizard } from "./wizard";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  await requireUser("/onboarding");
  const t = await getTranslations("onboarding");
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8">
      <BrandName />
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <OnboardingWizard />
    </main>
  );
}
