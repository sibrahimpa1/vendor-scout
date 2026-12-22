import type { Metadata } from "next";
import { VendorView } from "@/components/views/call";

export const metadata: Metadata = { title: "Vendor" };

export default async function Page({ params }: PageProps<"/vendors/[id]">) {
  const { id } = await params;
  return <VendorView id={id} />;
}
