import { redirect } from "next/navigation";
import { homeFor, pageUser } from "@/lib/session";

export default async function Home() {
  const user = await pageUser();
  redirect(homeFor(user?.role));
}
