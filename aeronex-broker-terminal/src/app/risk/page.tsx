import { redirect } from "next/navigation";
import { headers } from "next/headers";

export default async function Index() {
  const h = await headers();
  const slug = h.get("x-tenant-path-slug");
  const prefix = slug ? `/${slug}` : "";
  redirect(`${prefix}/risk/exposure`);
}
