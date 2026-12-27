import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ProgressDashboard } from "@/components/progress/ProgressDashboard";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/progress");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <ProgressDashboard />
    </div>
  );
}
