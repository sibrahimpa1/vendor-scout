import type { Metadata } from "next";
import { TryCall } from "@/components/views/try";

export const metadata: Metadata = { title: "Talk to the agent" };

export default function Page() {
  return <TryCall />;
}
