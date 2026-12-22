import type { Metadata } from "next";
import { Plan } from "@/components/views/plan";

export const metadata: Metadata = { title: "Plan" };

export default function Page() {
  return <Plan />;
}
