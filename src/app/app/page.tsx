import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";

export default function AppPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-muted">
          Loading बही-खाता…
        </div>
      }
    >
      <AppShell />
    </Suspense>
  );
}
