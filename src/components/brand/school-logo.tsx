/**
 * A school's own logo (uploaded in Settings → School logo) or, when it has
 * none, the default Atrium crest.
 */
import { cn } from "@/lib/utils/cn";
import { LogoMark } from "./logo";

export function SchoolLogo({ url, size = 40, label = "School crest", className }: { url: string | null | undefined; size?: number; label?: string; className?: string }) {
  if (!url) return <LogoMark size={size} label={label} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed Convex storage URL; next/image would need every deployment host configured
    <img src={url} alt={label} width={size} height={size} className={cn("shrink-0 rounded-[28%] bg-surface object-contain", className)} style={{ width: size, height: size }} />
  );
}
