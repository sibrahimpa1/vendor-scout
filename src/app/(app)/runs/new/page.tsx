import type { Metadata } from "next";
import { NewRun } from "@/components/views/runs";

export const metadata: Metadata = { title: "New run" };

export default function Page() {
  return <NewRun />;
}
