import type { Metadata } from "next";
import { CallView } from "@/components/views/call";

export const metadata: Metadata = { title: "Call" };

export default async function Page({ params }: PageProps<"/calls/[id]">) {
  const { id } = await params;
  return <CallView id={id} />;
}
