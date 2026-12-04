"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { UnifiedClientForm } from "@/components/clients/unified-client-form";

export default function NewClientPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const retiredConversion = searchParams.has("referralId");

  React.useEffect(() => {
    if (retiredConversion || session?.user?.role === "SPONSOR") {
      router.replace("/clients");
    }
  }, [router, retiredConversion, session?.user?.role]);

  if (retiredConversion || status === "loading" || session?.user?.role === "SPONSOR") {
    return null;
  }

  return (
    <div className="py-6 px-4 sm:px-6 lg:px-8">
      <UnifiedClientForm />
    </div>
  );
}
