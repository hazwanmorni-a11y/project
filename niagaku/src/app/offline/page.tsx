import { BrandName } from "@/components/brand/logo";

export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <BrandName />
      <h1 className="text-2xl font-bold">You&apos;re offline</h1>
      <p className="text-muted-foreground">
        NiagaKu needs a connection for this page. Check your data or Wi-Fi and try again.
      </p>
      <p className="text-muted-foreground" lang="ms">
        Tiada sambungan internet. Sila semak data atau Wi-Fi anda dan cuba lagi.
      </p>
    </main>
  );
}
