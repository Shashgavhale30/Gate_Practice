import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ReviewWorkbench } from "@/components/admin/ReviewWorkbench";

export const dynamic = "force-dynamic";

export default async function ImportReviewPage({
  params,
}: {
  params: Promise<{ importId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/admin/imports");
  }

  const { importId } = await params;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <ReviewWorkbench importId={importId} />
    </div>
  );
}
