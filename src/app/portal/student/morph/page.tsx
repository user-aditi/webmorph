import { redirect } from "next/navigation";

// The workspace is part of Home now (W-098): old and saved links keep working by forwarding every parameter.
type Params = Promise<Record<string, string | string[] | undefined>>;
export default async function MorphRedirect({ searchParams }: { searchParams: Params }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
  redirect("/portal/student" + (params.size ? `?${params}` : ""));
}
