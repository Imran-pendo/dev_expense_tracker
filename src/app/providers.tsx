import { useCallback, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthContext } from "@/features/auth/hooks/auth-context";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getSession } from "@/lib/session";

interface ProvidersProps {
  children: React.ReactNode;
}

function AuthProvider({ children }: ProvidersProps) {
  const auth = useAuth();
  const { user, workspace, signOut } = auth;

  // Register the signed-in user with Novus by Pendo whenever the user or the
  // active workspace changes (sign-in, sign-up, session restore, workspace
  // setup, and profile or workspace edits).
  useEffect(() => {
    if (!user) return;

    pendo.identify({
      visitor: {
        id: user.id,
        full_name: user.displayName,
        username: user.username,
        displayName: user.displayName,
        createdAt: user.createdAt,
        workspaceId: getSession()?.workspaceId ?? "",
      },
      ...(workspace && {
        account: {
          id: workspace.id,
          name: workspace.name,
          currency: workspace.currency,
          locale: workspace.locale,
          createdAt: workspace.createdAt,
        },
      }),
    });
  }, [user, workspace]);

  // Reset Novus by Pendo to a fresh anonymous visitor on sign-out so the next
  // user isn't tracked under the previous user's identity.
  const signOutAndClearPendo = useCallback(() => {
    signOut();
    pendo.clearSession?.();
  }, [signOut]);

  return (
    <AuthContext.Provider value={{ ...auth, signOut: signOutAndClearPendo }}>
      {children}
    </AuthContext.Provider>
  );
}

export function Providers({ children }: ProvidersProps) {
  return (
    <TooltipProvider>
      <AuthProvider>
        {children}
        <Toaster richColors position="top-right" />
      </AuthProvider>
    </TooltipProvider>
  );
}
