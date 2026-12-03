/**
 * Sidebar open/closed preference. The sidebar starts OPEN after every sign-in;
 * if the user closes it, it stays closed (across pages and reloads) until they
 * open it again or sign in afresh.
 */
import { STORAGE_NAMESPACE } from "@/lib/constants/product";

const KEY = `${STORAGE_NAMESPACE}-sidebar-collapsed`;

export function readSidebarCollapsed(): boolean {
  try { return window.localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function writeSidebarCollapsed(collapsed: boolean) {
  try { window.localStorage.setItem(KEY, collapsed ? "1" : "0"); } catch { /* ignore */ }
}
/** Called on the sign-in screen so the next session starts with the sidebar open. */
export function resetSidebarCollapsed() {
  try { window.localStorage.removeItem(KEY); } catch { /* ignore */ }
}
