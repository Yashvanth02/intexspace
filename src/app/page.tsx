import type { Metadata } from "next";
import { LegacyPage } from "@/components/LegacyPage";
import { getLegacyPage } from "@/lib/legacy-pages";

const defaultMetadata: Metadata = {
  title: "Intexspace Solutions Pvt Ltd - Architecture, Interiors & Turnkey Projects",
  description:
    "Intexspace Solutions Pvt Ltd provides architectural design, turnkey interiors, MEP, project management and facility maintenance across India.",
};
export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegacyPage("index.html");
  return page ? { title: page.title, description: page.description } : defaultMetadata;
}

export const dynamic = "force-dynamic";

export default async function Home() {
  const page = await getLegacyPage("index.html");

  if (!page) {
    return null;
  }

  return <LegacyPage page={page} />;
}
