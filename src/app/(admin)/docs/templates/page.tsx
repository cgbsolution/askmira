import React, { Suspense } from "react";

import { TemplatesView } from "@/components/docs/DocsViews";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Templates" };

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <TemplatesView />
    </Suspense>
  );
}
