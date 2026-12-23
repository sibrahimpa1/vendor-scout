import type { Metadata } from "next";
import { Guide } from "@/components/views/guide";

export const metadata: Metadata = { title: "How to use" };

export default function Page() {
  return <Guide />;
}
