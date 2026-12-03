"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { useEffect } from "react";

import { AccessDenied } from "@/components/common/AccessDenied";
import { AppHeader } from "@/components/layout/AppHeader";
import { OperatorBanner } from "@/components/operators/OperatorBanner";
import { PrivacySetupBanner } from "@/components/compliance/PrivacySetupBanner";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { PageTabsOutlet, PageTabsProvider, PageTabStrip } from "@/components/layout/PageTabs";
import { PlatformHeader, PlatformSidebar } from "@/components/layout/PlatformShell";
import { ConnectorRailProvider, ConnectorSidebar } from "@/components/layout/ConnectorSidebar";
import { SIDEBAR_COOKIE_NAME, SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/context/AuthContext";
import {
  decideAccess,
  isPlatformOwner,
  isPlatformPath,
  linkedProduct,
  PLATFORM_HOME,
  resolvePage,
} from "@/lib/access";

/**
 * The page, or why it cannot be opened. Presentation only: the page is not
 * rendered, so it makes no API calls the person was never going to be
 * allowed. The API refuses them regardless. Reads the address from the tab
 * it is drawn in (PageTabs), so a tab behind is judged by its own page.
 */
function GatedPage({ children }: { children: React.ReactNode }) {
  const { user, tenant } = useAuth();
  const pathname = usePathname();
  const decision = decideAccess(pathname, user, tenant);
  if (decision === "allowed") return <>{children}</>;
  return <AccessDenied reason={decision} product={linkedProduct(resolvePage(pathname)?.section, tenant)} />;
}

/**
 * Whether the rail was left expanded last time. Only called once the session
 * has loaded, which never happens during server rendering.
 */
function sidebarWasOpen(): boolean {
  return !document.cookie.split("; ").includes(`${SIDEBAR_COOKIE_NAME}=false`);
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  // Client-side gate. The backend rejects an unauthenticated request anyway —
  // this exists so the user lands on sign-in rather than an empty shell, and
  // comes back to the page they were trying to open.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, isAuthenticated, router, pathname]);

  // A temporary password is replaced before anything else is opened; then,
  // where the workspace requires it, two-step sign-in is set up.
  const mustChangePassword = Boolean(user?.must_change_password);
  const mustSetUpTwoStep = !mustChangePassword && Boolean(user?.two_step_required);
  useEffect(() => {
    if (isLoading) return;
    if (mustChangePassword) router.replace("/change-password");
    else if (mustSetUpTwoStep) router.replace("/two-step-setup");
  }, [isLoading, mustChangePassword, mustSetUpTwoStep, router]);

  // The super admin runs the platform, not a company: any other page — the
  // home page after sign-in included — takes them to the platform console.
  const platformOwner = isPlatformOwner(user);
  const offConsole = platformOwner && !isPlatformPath(pathname);
  useEffect(() => {
    if (!isLoading && offConsole && !mustChangePassword && !mustSetUpTwoStep) {
      router.replace(PLATFORM_HOME);
    }
  }, [isLoading, offConsole, mustChangePassword, mustSetUpTwoStep, router]);

  if (isLoading || !isAuthenticated || mustChangePassword || mustSetUpTwoStep || offConsole) {
    return (
      <div className="flex min-h-screen flex-col gap-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (platformOwner) {
    // Its own shell: no HR modules, no Miraa rail, no company banners.
    return (
      <TooltipProvider delayDuration={200}>
        <SidebarProvider defaultOpen={sidebarWasOpen()} className="min-w-0 flex-1">
          <PlatformSidebar />
          <SidebarInset className="min-w-0">
            <PlatformHeader />
            <div className="mx-auto w-full max-w-(--breakpoint-2xl) flex-1 p-4 md:p-6">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      {/* Pages open as tabs below the header when the person turns that on. */}
      <PageTabsProvider>
        {/* Two rails, each with its own state: navigation on the left, quick access on the right. */}
        <ConnectorRailProvider>
          <SidebarProvider defaultOpen={sidebarWasOpen()} className="min-w-0 flex-1">
            <AppSidebar />
            <SidebarInset className="min-w-0">
              <AppHeader />
              <PageTabStrip />
              <div className="mx-auto w-full max-w-(--breakpoint-2xl) flex-1 p-4 md:p-6">
                <OperatorBanner />
                <PrivacySetupBanner />
                <PageTabsOutlet>
                  <GatedPage>{children}</GatedPage>
                </PageTabsOutlet>
              </div>
            </SidebarInset>
          </SidebarProvider>
          <ConnectorSidebar />
        </ConnectorRailProvider>
      </PageTabsProvider>
    </TooltipProvider>
  );
}
