"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import type { ProductRoles } from "@/lib/access";
import { get } from "@/lib/api";

const NONE: ProductRoles = {};

/**
 * One request for everybody on the page. The header, the sidebar and the
 * connector rail each ask for the roles; without sharing, every page load sent
 * the same request several times over, each one queuing for a database
 * connection with the page's real work. Kept briefly, per person and workspace,
 * so an account switch or a new sign-in asks afresh.
 */
const SHARED_FOR_MS = 60_000;
const shared = new Map<string, { at: number; roles: Promise<ProductRoles> }>();

function rolesFor(key: string): Promise<ProductRoles> {
  const hit = shared.get(key);
  if (hit && Date.now() - hit.at < SHARED_FOR_MS) return hit.roles;
  const roles = get<{ roles: ProductRoles }>("/products/roles/me")
    .then((data) => data.roles ?? NONE)
    .catch((error) => {
      shared.delete(key); // a failure is not remembered: the next caller tries again
      throw error;
    });
  shared.set(key, { at: Date.now(), roles });
  return roles;
}

/**
 * The signed-in person's role in each linked product that says who is who there:
 * Saleinx and ProcureFlow roles, and the helpdesk's IT team (engineer, admin).
 * Read from the product's last people sync; the product checks again itself.
 */
export function useProductRoles(): ProductRoles {
  const { tenant, user } = useAuth();
  const linked = Object.values(tenant?.linked_products ?? {}).some(Boolean);
  const key = linked && tenant && user ? `${user.id}:${tenant.id}` : null;
  const [state, setState] = useState<{ key: string; roles: ProductRoles } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    rolesFor(key)
      .then((roles) => {
        if (!cancelled) setState({ key, roles });
      })
      .catch(() => {
        // As before: no roles shown when the request fails.
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return state && state.key === key ? state.roles : NONE;
}
