import type { Metadata } from "next";
import { RunView } from "@/components/views/run";

export const metadata: Metadata = { title: "Run" };

export default async function Page({ params }: PageProps<"/runs/[id]">) {
  const { id } = await params;
  return <RunView id={id} />;
}
