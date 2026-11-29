import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { InviteForm, RemoveMemberButton, RevokeInviteButton } from "./team-client";

export default async function TeamPage({ params }: PageProps<"/app/[businessId]/settings/team">) {
  const { businessId } = await params;
  const { business, role, user } = await getBusinessContext(businessId);
  const t = await getTranslations("settings.team");
  const supabase = await createClient();
  const isOwner = role === "owner";

  const [{ data: team }, { data: invites }] = await Promise.all([
    supabase.rpc("list_team", { p_business_id: businessId }),
    isOwner
      ? supabase
          .from("business_invites")
          .select("id, email, created_at, expires_at")
          .eq("business_id", businessId)
          .is("accepted_at", null)
          .is("revoked_at", null)
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: false })
      : Promise.resolve({
          data: [] as { id: string; email: string; created_at: string; expires_at: string }[],
        }),
  ]);

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("inviteTitle")}</CardTitle>
            <CardDescription>{t("inviteDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <InviteForm businessId={businessId} businessName={business.name} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("members", { count: team?.length ?? 0 })}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y" data-testid="team-list">
            {(team ?? []).map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.full_name || m.email}
                    {m.user_id === user.id ? (
                      <span className="text-muted-foreground"> {t("you")}</span>
                    ) : null}
                  </p>
                  {m.full_name ? <p className="truncate text-sm text-muted-foreground">{m.email}</p> : null}
                </div>
                <Badge variant={m.role === "owner" ? "secondary" : "muted"}>{t(`role.${m.role}`)}</Badge>
                {isOwner && m.role === "staff" ? (
                  <RemoveMemberButton
                    businessId={businessId}
                    userId={m.user_id}
                    label={m.full_name || m.email}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {isOwner && invites && invites.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("pending")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y" data-testid="invite-list">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{i.email}</p>
                    <p className="text-sm text-muted-foreground">
                      {t("expires", { date: formatDateTime(new Date(i.expires_at), business.timezone) })}
                    </p>
                  </div>
                  <RevokeInviteButton businessId={businessId} inviteId={i.id} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
