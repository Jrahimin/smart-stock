import { Suspense } from "react";

import { RegisterPageClient } from "@/features/auth/components/register-page-client";

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPageClient />
    </Suspense>
  );
}
