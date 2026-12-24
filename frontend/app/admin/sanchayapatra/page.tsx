import { TerminalAppShell } from "@/components/layout/terminal-app-shell";
import { AdminRoute } from "@/features/auth/components/admin-route";
import { SanchayapatraAdmin } from "@/features/wealth/components/sanchayapatra-admin";

export default function AdminSanchayapatraPage() {
  return (
    <TerminalAppShell>
      <AdminRoute>
        <SanchayapatraAdmin />
      </AdminRoute>
    </TerminalAppShell>
  );
}
