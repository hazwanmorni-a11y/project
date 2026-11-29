import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export async function ComingSoon({ feature, phase }: { feature: string; phase: number }) {
  const t = await getTranslations("comingSoon");
  return (
    <div className="grid grid-cols-1 gap-4">
      <h1 className="text-2xl font-bold">{t(`${feature}.title`)}</h1>
      <Card>
        <CardHeader>
          <Badge variant="secondary" className="w-fit">
            {t("badge", { phase })}
          </Badge>
          <CardTitle>{t(`${feature}.title`)}</CardTitle>
          <CardDescription>{t(`${feature}.description`)}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">{t("note")}</CardContent>
      </Card>
    </div>
  );
}
