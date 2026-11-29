import { getTranslations } from "next-intl/server";
import { getBusinessContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage({ params }: PageProps<"/app/[businessId]/settings/profile">) {
  const { businessId } = await params;
  const { user } = await getBusinessContext(businessId);
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();
  const t = await getTranslations("settings.profile");
  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <ProfileForm email={user.email ?? user.phone ?? ""} fullName={profile?.full_name ?? ""} />
    </div>
  );
}
