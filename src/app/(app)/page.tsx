import type { Metadata } from "next";
import { Guide } from "@/components/views/guide";

export const metadata: Metadata = { title: "How to use" };

/** The first screen: how to click through the demo. The working screens start at /overview. */
export default function Page() {
  return <Guide />;
}
