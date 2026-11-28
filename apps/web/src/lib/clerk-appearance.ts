import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/nextjs";

type ClerkAppearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

/**
 * Apariencia global de Clerk alineada a los tokens de marca de Analítica 360
 * (`tokens.css` y `paletas.css`), compatible con modo claro, oscuro y paletas por comercio.
 */
export const clerkAparienciaAnalitica: ClerkAppearance = {
  options: {
    socialButtonsPlacement: "top",
    socialButtonsVariant: "blockButton",
    termsPageUrl: "/terminos",
    privacyPageUrl: "/privacidad",
  },
  variables: {
    colorPrimary: "var(--brand-btn-primary)",
    colorPrimaryForeground: "#ffffff",
    colorDanger: "var(--brand-danger)",
    colorSuccess: "var(--brand-ok)",
    colorWarning: "var(--brand-warn)",
    colorBackground: "var(--card)",
    colorForeground: "var(--card-foreground)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorInput: "var(--brand-input-bg)",
    colorInputForeground: "var(--brand-input-text)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorNeutral: "var(--foreground)",
    fontFamily: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
    fontFamilyButtons: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
    borderRadius: "0.625rem",
  },
  elements: {
    card: {
      borderRadius: "1rem",
      border: "1px solid var(--border)",
      boxShadow: "0 18px 40px -24px rgba(15, 23, 42, 0.25)",
    },
    modalContent: {
      borderRadius: "1rem",
      border: "1px solid var(--border)",
    },
    headerTitle: {
      fontWeight: "700",
      letterSpacing: "-0.02em",
      color: "var(--foreground)",
    },
    headerSubtitle: {
      color: "var(--muted-foreground)",
    },
    formButtonPrimary: {
      backgroundColor: "var(--brand-btn-primary)",
      color: "#ffffff",
      fontWeight: "600",
      minHeight: "2.625rem",
      boxShadow: "0 8px 20px -10px rgba(79, 70, 229, 0.55)",
    },
    formFieldLabel: {
      color: "var(--foreground)",
      fontWeight: "500",
    },
    formFieldInput: {
      backgroundColor: "var(--brand-input-bg)",
      color: "var(--brand-input-text)",
      borderColor: "var(--brand-input-border)",
      minHeight: "2.5rem",
    },
    socialButtonsBlockButton: {
      borderColor: "var(--border)",
      backgroundColor: "var(--background)",
      color: "var(--foreground)",
      fontWeight: "500",
      minHeight: "2.5rem",
    },
    dividerLine: {
      backgroundColor: "var(--border)",
    },
    dividerText: {
      color: "var(--muted-foreground)",
    },
    footerActionLink: {
      color: "var(--brand-btn-primary)",
      fontWeight: "600",
    },
    otpCodeFieldInput: {
      borderColor: "var(--brand-input-border)",
      backgroundColor: "var(--brand-input-bg)",
      color: "var(--brand-input-text)",
    },
    userButtonPopoverCard: {
      border: "1px solid var(--border)",
      backgroundColor: "var(--card)",
    },
    organizationSwitcherPopoverCard: {
      border: "1px solid var(--border)",
      backgroundColor: "var(--card)",
    },
  },
};

/**
 * Variante sin caja externa duplicada para integrar `<SignIn />` y `<SignUp />`
 * dentro de `AuthShell`.
 */
export const clerkAparienciaTarjetaEmbebida: ClerkAppearance = {
  options: {
    logoPlacement: "none",
    socialButtonsPlacement: "top",
    socialButtonsVariant: "blockButton",
    termsPageUrl: "/terminos",
    privacyPageUrl: "/privacidad",
  },
  elements: {
    rootBox: {
      width: "100%",
    },
    cardBox: {
      width: "100%",
      boxShadow: "none",
      border: "none",
      backgroundColor: "transparent",
    },
    card: {
      width: "100%",
      backgroundColor: "transparent",
      border: "none",
      boxShadow: "none",
      padding: "1.5rem 1.35rem 1rem",
    },
    footer: {
      background: "transparent",
      borderTop: "1px solid var(--border)",
      paddingTop: "0.875rem",
    },
  },
};
