import { redirect } from "next/navigation";

/** The guide moved to the first screen. Old links still land on it. */
export default function Page() {
  redirect("/");
}
