"use client";
/**
 * Client half: the Convex React client with Convex Auth, plus the active
 * school-membership selector used by `useSchoolQuery` / `useSchoolMutation`.
 */
import type { ReactNode } from "react";
import { ConvexAuthNextjsProvider } from "@convex-dev/auth/nextjs";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexQueryCacheProvider } from "convex-helpers/react/cache/provider";
import { CONVEX_URL, isConvexConfigured, isOfflineDemo } from "./config";
import { MembershipProvider, OfflineMembershipProvider } from "./membership";
import { demoRuntime } from "@/lib/demo/runtime";

const client = isConvexConfigured ? new ConvexReactClient(CONVEX_URL) : null;

/**
 * Offline demo build: the school backend runs in the browser (a worker running
 * the real Convex functions on the demo school's data); this client talks to it.
 */
const offlineClient = isOfflineDemo ? (demoRuntime()?.offlineBackend()?.client ?? null) : null;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (offlineClient) {
    return (
      <ConvexProvider client={offlineClient}>
        <ConvexQueryCacheProvider expiration={5 * 60_000} maxIdleEntries={200}>
          <OfflineMembershipProvider>{children}</OfflineMembershipProvider>
        </ConvexQueryCacheProvider>
      </ConvexProvider>
    );
  }
  if (!client) return <>{children}</>;
  return (
    <ConvexAuthNextjsProvider client={client}>
      {/* Keeps school-query subscriptions alive for 5 minutes after their last user unmounts (tab switches are instant). */}
      <ConvexQueryCacheProvider expiration={5 * 60_000} maxIdleEntries={200}>
        <MembershipProvider>{children}</MembershipProvider>
      </ConvexQueryCacheProvider>
    </ConvexAuthNextjsProvider>
  );
}
