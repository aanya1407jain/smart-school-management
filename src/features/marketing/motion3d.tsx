"use client";
/**
 * Light 3D for the public site, used only where depth carries meaning.
 * Everything falls back to flat, still layouts under prefers-reduced-motion
 * and on touch screens (no hover tilt).
 */
import { useRef, type ReactNode } from "react";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils/cn";

const SPRING = { stiffness: 180, damping: 18, mass: 0.5 };

/** Leans toward the pointer, with a soft glare. `max` is the tilt in degrees. */
export function TiltCard({ children, className, max = 7, glare = true }: { children: ReactNode; className?: string; max?: number; glare?: boolean }) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5), py = useMotionValue(0.5);
  const rx = useSpring(useTransform(py, [0, 1], [max, -max]), SPRING);
  const ry = useSpring(useTransform(px, [0, 1], [-max, max]), SPRING);
  const gx = useTransform(px, (v) => `${v * 100}%`), gy = useTransform(py, (v) => `${v * 100}%`);
  const glareBg = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgb(255 255 255 / 0.35), transparent 45%)`;
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <div className="h-full [perspective:1100px]">
      <motion.div
        className={cn("group/tilt relative [transform-style:preserve-3d]", className)}
        style={{ rotateX: rx, rotateY: ry }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width);
          py.set((e.clientY - r.top) / r.height);
        }}
        onPointerLeave={() => { px.set(0.5); py.set(0.5); }}
      >
        {children}
        {glare && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100" style={{ background: glareBg }} />}
      </motion.div>
    </div>
  );
}

/** Starts leaned back in 3D and settles flat as it scrolls into view (product windows). */
export function ScrollTilt({ children, className, from = 22 }: { children: ReactNode; className?: string; from?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotateX = useSpring(useTransform(scrollYProgress, [0, 1], [from, 0]), { stiffness: 120, damping: 24 });
  const scale = useSpring(useTransform(scrollYProgress, [0, 1], [0.92, 1]), { stiffness: 120, damping: 24 });
  if (reduce) return <div ref={ref} className={className}>{children}</div>;
  return (
    <div ref={ref} className={cn("[perspective:1400px]", className)}>
      <motion.div style={{ rotateX, scale, transformOrigin: "50% 100%" }}>{children}</motion.div>
    </div>
  );
}

/** Follows the pointer anywhere inside `area` (used for the check-in phone). */
export function usePointerTilt(max = 10) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0), py = useMotionValue(0);
  const rotateY = useSpring(useTransform(px, [-1, 1], [-max, max]), SPRING);
  const rotateX = useSpring(useTransform(py, [-1, 1], [max * 0.7, -max * 0.7]), SPRING);
  return {
    reduce,
    style: reduce ? undefined : { rotateX, rotateY },
    handlers: reduce ? {} : {
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set(((e.clientX - r.left) / r.width) * 2 - 1);
        py.set(((e.clientY - r.top) / r.height) * 2 - 1);
      },
      onPointerLeave: () => { px.set(0); py.set(0); },
    },
  };
}
