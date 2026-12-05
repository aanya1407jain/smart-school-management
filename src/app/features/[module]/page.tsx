import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeatureModulePage } from "@/features/marketing/feature-pages";
import { FEATURE_PAGES, featurePage } from "@/features/marketing/content";

export const dynamicParams = false;
export const generateStaticParams = () => FEATURE_PAGES.map((p) => ({ module: p.slug }));

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const page = featurePage((await params).module);
  return page ? { title: page.seoTitle, description: page.seoDescription } : {};
}

export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  const page = featurePage((await params).module);
  if (!page) notFound();
  return <FeatureModulePage page={page} />;
}
