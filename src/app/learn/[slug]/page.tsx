import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideView } from "@/components/learn/guide-view";
import { GUIDES, guideBySlug } from "@/lib/learn/guides";

export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: guideBySlug(slug)?.title ?? "Learn" };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!guideBySlug(slug)) notFound();
  return <GuideView slug={slug} />;
}
