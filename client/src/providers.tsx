import { AuthUIProvider } from "@daveyplate/better-auth-ui"
import { authClient } from "@/lib/auth-client"
import { useNavigate, NavLink } from "react-router-dom"

export function Providers({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()

  return (
      <AuthUIProvider
        authClient={authClient}
        navigate={navigate}
        Link={(props)=><NavLink {...props} to={props.href}/>}
      >
          {children}
      </AuthUIProvider>
    )
}

/* 
This code defines a global wrapper component (a "Provider") that sets up the authentication UI for your entire React application.

It acts as the "bridge" between Better Auth (the logic), React Router (the navigation), and a UI Library (the buttons and forms). */