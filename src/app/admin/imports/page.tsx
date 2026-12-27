import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ImportUploader } from "@/components/admin/ImportUploader";

export const dynamic = "force-dynamic";

export default async function ImportsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/admin/imports");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <ImportUploader />
    </div>
  );
}
