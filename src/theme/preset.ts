import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";

/**
 * PrimeVue Aura dark-mode preset customizations for Together Expenses.
 * Adapts semantic and component tokens so cards, sidebar items, buttons, inputs,
 * messages, segmented controls, progress bars, and overlays inherit the active
 * background-adaptive CSS variables instead of Aura's opaque zinc greys.
 *
 * Connected to:
 * - Applied in `src/main.ts` via PrimeVue theme configuration (`ExpensesTheme` / `DrawerPreset`).
 * - Consumes CSS custom properties driven by `src/style.css` and `src/lib/dashboard-layout.ts`.
 * - Verified directly by `tests/primevue-drawer-preset.test.ts` (border & header tokens).
 */
export const DrawerPreset = definePreset(Aura, {
  semantic: {
    typography: {
      fontFamily: "'Meiryo UI', Meiryo, sans-serif",
    },
    primary: {
      50: "#ecfdf6",
      100: "#d0fbe9",
      200: "#a5f5d6",
      300: "#6cebc0",
      400: "#38e2ab",
      500: "#2ac294",
      600: "#1fa17a",
      700: "#188062",
      800: "#14654f",
      900: "#115241",
      950: "#07231a",
      color: "var(--accent)",
      contrastColor: "var(--on-accent)",
      hoverColor: "#50eab7",
      activeColor: "var(--green)",
    },
    text: {
      color: "var(--text-color)",
      hoverColor: "#f3faf7",
      mutedColor: "var(--muted)",
      hoverMutedColor: "#b8cbc2",
    },
    content: {
      borderRadius: "0.75rem",
      background: "var(--surface)",
      hoverBackground: "rgba(255, 255, 255, 0.08)",
      borderColor: "var(--border)",
      color: "var(--text-color)",
      hoverColor: "#f3faf7",
    },
    formField: {
      borderRadius: "0.75rem",
      paddingX: "0.75rem",
      paddingY: "0.5rem",
      background: "var(--input-bg)",
      disabledBackground: "rgba(255, 255, 255, 0.04)",
      filledBackground: "var(--input-bg)",
      filledHoverBackground: "var(--surface-card-hover)",
      filledFocusBackground: "var(--input-bg)",
      borderColor: "var(--border)",
      hoverBorderColor: "rgba(255, 255, 255, 0.22)",
      focusBorderColor: "var(--accent)",
      invalidBorderColor: "var(--danger)",
      color: "var(--text-color)",
      disabledColor: "var(--text-dim)",
      placeholderColor: "var(--text-dim)",
      iconColor: "rgba(226, 237, 232, 0.72)",
      shadow: "none",
    },
    list: {
      option: {
        borderRadius: "0.5rem",
        focusBackground: "rgba(255, 255, 255, 0.08)",
        selectedBackground: "var(--success-bg)",
        selectedFocusBackground: "color-mix(in srgb, var(--accent) 22%, transparent)",
        color: "var(--text-color)",
        focusColor: "#ffffff",
        selectedColor: "var(--accent)",
        selectedFocusColor: "var(--accent)",
        icon: {
          color: "rgba(226, 237, 232, 0.78)",
          focusColor: "#ffffff",
        },
      },
      optionGroup: {
        color: "var(--muted)",
      },
    },
    navigation: {
      item: {
        padding: "0.45rem 0.75rem",
        borderRadius: "0.75rem",
        gap: "0.625rem",
        color: "rgba(226, 237, 232, 0.88)",
        focusBackground: "rgba(255, 255, 255, 0.09)",
        focusColor: "#ffffff",
        activeBackground: "color-mix(in srgb, var(--accent) 16%, transparent)",
        activeColor: "#ffffff",
        icon: {
          color: "rgba(226, 237, 232, 0.82)",
          focusColor: "#ffffff",
          activeColor: "var(--accent)",
        },
      },
      submenuLabel: {
        color: "rgba(226, 237, 232, 0.62)",
      },
    },
    overlay: {
      select: {
        borderRadius: "0.875rem",
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        shadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
      },
      popover: {
        borderRadius: "0.875rem",
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        shadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
      },
      modal: {
        borderRadius: "1.25rem",
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        shadow: "0 20px 48px rgba(0, 0, 0, 0.6)",
      },
    },
    highlight: {
      background: "var(--success-bg)",
      focusBackground: "color-mix(in srgb, var(--accent) 22%, transparent)",
      color: "var(--accent)",
      focusColor: "#ffffff",
    },
    mask: {
      background: "var(--surface-backdrop)",
    },
  },
  components: {
    card: {
      root: {
        background: "var(--surface)",
        borderRadius: "1rem",
        color: "var(--text-color)",
        shadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
      },
      body: {
        padding: "1rem",
        gap: "0.75rem",
      },
      caption: {
        gap: "0.25rem",
      },
      title: {
        fontSize: "1.0625rem",
        fontWeight: "700",
      },
      subtitle: {
        color: "var(--muted)",
        fontSize: "0.75rem",
        fontWeight: "500",
      },
      css: () => `
        .p-card {
          border: 1px solid var(--border);
          transition: border-color 150ms ease, background-color 150ms ease;
        }

        @media (min-width: 768px) {
          .p-card .p-card-body {
            padding: 1.5rem;
          }
        }

        .p-card.card-compact .p-card-body {
          padding: 0.875rem 1rem;
        }

        .p-card.card-tight .p-card-body {
          padding: 0.75rem 0.875rem;
        }

        .p-card.card-flush .p-card-body {
          padding: 0;
        }

        .p-card.card-inner {
          --p-card-background: var(--surface-card);
          background: var(--surface-card);
          border-radius: 0.875rem;
        }

        .p-card.card-inner .p-card-body {
          padding: 0.875rem 1rem;
        }

        .p-card.card-danger {
          --p-card-background: var(--danger-bg);
          background: var(--danger-bg);
          border-color: var(--danger-border);
        }

        .p-card.card-success {
          --p-card-background: var(--success-bg);
          background: var(--success-bg);
          border-color: var(--success-border);
        }

        .p-card.card-warning {
          --p-card-background: var(--warning-bg);
          background: var(--warning-bg);
          border-color: var(--warning-border);
        }

        .p-card.card-accent {
          border-width: 2px;
          border-color: var(--accent);
        }
      `,
    },
    sidebar: {
      root: {
        borderColor: "var(--border)",
      },
      panel: {
        background: "transparent",
        color: "var(--text-color)",
      },
      groupLabel: {
        color: "rgba(226, 237, 232, 0.58)",
        fontSize: "0.7rem",
        fontWeight: "600",
      },
      groupAction: {
        color: "rgba(226, 237, 232, 0.78)",
        focusColor: "#ffffff",
        focusBackground: "rgba(255, 255, 255, 0.10)",
      },
      menuButton: {
        height: "2.375rem",
        padding: "0.4rem 0.75rem",
        gap: "0.625rem",
        borderRadius: "0.75rem",
        iconOnlyWidth: "2.375rem",
        color: "rgba(226, 237, 232, 0.88)",
        focusBackground: "rgba(255, 255, 255, 0.09)",
        focusColor: "#ffffff",
        activeBackground: "color-mix(in srgb, var(--accent) 16%, transparent)",
        activeColor: "#ffffff",
        icon: {
          color: "rgba(226, 237, 232, 0.84)",
          focusColor: "#ffffff",
          size: "1.125rem",
        },
      },
      main: {
        borderRadius: "1rem",
      },
      css: () => `
        .p-sidebar-menu-button {
          color: rgba(226, 237, 232, 0.88);
          transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
        }

        .p-sidebar-menu-button svg {
          color: rgba(226, 237, 232, 0.86);
          opacity: 1;
          overflow: visible;
          transition: color 150ms ease;
        }

        .p-sidebar-menu-button:hover {
          background: rgba(255, 255, 255, 0.09);
          color: #ffffff;
        }

        .p-sidebar-menu-button:hover svg {
          color: #ffffff;
        }

        .p-sidebar-menu-button[data-active="true"],
        .p-sidebar-menu-button[data-p-active="true"],
        .p-sidebar-menu-button.p-sidebar-menu-button-active {
          background: color-mix(in srgb, var(--accent) 16%, transparent);
          color: #ffffff;
          box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 32%, transparent);
          font-weight: 600;
        }

        .p-sidebar-menu-button[data-active="true"] svg,
        .p-sidebar-menu-button[data-p-active="true"] svg,
        .p-sidebar-menu-button.p-sidebar-menu-button-active svg {
          color: var(--accent);
        }

        .p-sidebar[data-collapsible="icon"] .p-sidebar-menu-button {
          width: 2.375rem;
          height: 2.375rem;
          padding: 0;
          justify-content: center;
          margin-inline: auto;
        }

        .p-sidebar[data-collapsible="icon"] .p-sidebar-menu-button > a {
          justify-content: center;
          gap: 0;
          width: 100%;
          height: 100%;
          overflow: visible;
        }

        .p-sidebar[data-collapsible="icon"] .p-sidebar-menu-button > a > span {
          display: none;
        }

        .p-sidebar-trigger {
          color: rgba(226, 237, 232, 0.88);
          width: 2.25rem;
          height: 2.25rem;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .p-sidebar-trigger svg {
          flex-shrink: 0;
          overflow: visible;
        }

        .p-sidebar-trigger:hover {
          background: rgba(255, 255, 255, 0.10);
          color: #ffffff;
        }
      `,
    },
    button: {
      root: {
        borderRadius: "0.75rem",
        primary: {
          background: "var(--accent)",
          hoverBackground: "#50eab7",
          activeBackground: "var(--green)",
          borderColor: "var(--accent)",
          hoverBorderColor: "#50eab7",
          activeBorderColor: "var(--green)",
          color: "var(--on-accent)",
          hoverColor: "var(--on-accent)",
          activeColor: "var(--on-accent)",
        },
        secondary: {
          background: "rgba(255, 255, 255, 0.09)",
          hoverBackground: "rgba(255, 255, 255, 0.15)",
          activeBackground: "rgba(255, 255, 255, 0.20)",
          borderColor: "var(--border)",
          hoverBorderColor: "rgba(255, 255, 255, 0.20)",
          activeBorderColor: "rgba(255, 255, 255, 0.26)",
          color: "var(--text-color)",
          hoverColor: "#ffffff",
          activeColor: "#ffffff",
        },
        success: {
          background: "var(--success)",
          hoverBackground: "var(--accent)",
          activeBackground: "#1fa17a",
          borderColor: "var(--success)",
          hoverBorderColor: "var(--accent)",
          activeBorderColor: "#1fa17a",
          color: "var(--on-accent)",
          hoverColor: "var(--on-accent)",
          activeColor: "var(--on-accent)",
        },
        danger: {
          background: "var(--danger)",
          hoverBackground: "#f26b68",
          activeBackground: "#dc3c39",
          borderColor: "var(--danger)",
          hoverBorderColor: "#f26b68",
          activeBorderColor: "#dc3c39",
          color: "#ffffff",
          hoverColor: "#ffffff",
          activeColor: "#ffffff",
        },
      },
      outlined: {
        primary: {
          borderColor: "color-mix(in srgb, var(--accent) 48%, transparent)",
          color: "var(--accent)",
          hoverBackground: "color-mix(in srgb, var(--accent) 12%, transparent)",
          activeBackground: "color-mix(in srgb, var(--accent) 20%, transparent)",
        },
        secondary: {
          borderColor: "rgba(255, 255, 255, 0.16)",
          color: "rgba(226, 237, 232, 0.90)",
          hoverBackground: "rgba(255, 255, 255, 0.08)",
          activeBackground: "rgba(255, 255, 255, 0.14)",
        },
        success: {
          borderColor: "var(--success-border)",
          color: "var(--accent)",
          hoverBackground: "var(--success-bg)",
          activeBackground: "color-mix(in srgb, var(--success) 24%, transparent)",
        },
        warn: {
          borderColor: "var(--warning-border)",
          color: "var(--warning-colour)",
          hoverBackground: "var(--warning-bg)",
          activeBackground: "color-mix(in srgb, var(--warning) 24%, transparent)",
        },
        danger: {
          borderColor: "var(--danger-border)",
          color: "var(--danger-colour)",
          hoverBackground: "var(--danger-bg)",
          activeBackground: "color-mix(in srgb, var(--danger) 24%, transparent)",
        },
      },
      text: {
        primary: {
          color: "var(--accent)",
          hoverBackground: "color-mix(in srgb, var(--accent) 12%, transparent)",
          activeBackground: "color-mix(in srgb, var(--accent) 20%, transparent)",
        },
        secondary: {
          color: "rgba(226, 237, 232, 0.84)",
          hoverBackground: "rgba(255, 255, 255, 0.09)",
          activeBackground: "rgba(255, 255, 255, 0.15)",
        },
        danger: {
          color: "var(--danger-colour)",
          hoverBackground: "var(--danger-bg)",
          activeBackground: "color-mix(in srgb, var(--danger) 24%, transparent)",
        },
      },
      link: {
        color: "var(--accent)",
        hoverColor: "#50eab7",
        activeColor: "var(--green)",
      },
    },
    drawer: {
      root: {
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        shadow: "var(--surface-drawer-shadow)",
      },
      css: ({ dt }) => `
        /* Keep drawer edges flush against the viewport; only the header separator gets a border. */
        .p-drawer,
        .p-drawer-full .p-drawer,
        .p-drawer-top .p-drawer,
        .p-drawer-bottom .p-drawer,
        .p-drawer-left .p-drawer,
        .p-drawer-right .p-drawer {
          border-bottom: none;
          border-left: none;
          border-right: none;
        }

        .p-drawer-bottom .p-drawer {
          border-radius: 24px 24px 0 0;
        }

        .p-drawer-bottom .p-drawer-header {
          position: relative;
          padding-top: 1.35rem;
        }

        .p-drawer-bottom .p-drawer-header::before {
          content: "";
          position: absolute;
          top: 8px;
          left: 50%;
          transform: translateX(-50%);
          width: 36px;
          height: 4px;
          border-radius: 9999px;
          background: rgba(255, 255, 255, 0.24);
          pointer-events: none;
        }

        .p-drawer-header {
          border-bottom: 1px solid ${dt("drawer.border.color")};
        }
      `,
    },
    dialog: {
      root: {
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        borderRadius: "1.25rem",
      },
    },
    menu: {
      root: {
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        borderRadius: "0.875rem",
        shadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
      },
      list: {
        padding: "0.375rem",
        gap: "0.125rem",
      },
      submenuLabel: {
        padding: "0.375rem 0.625rem 0.25rem",
        fontSize: "0.6875rem",
        fontWeight: "600",
        color: "rgba(226, 237, 232, 0.56)",
      },
      separator: {
        borderColor: "var(--border)",
      },
    },
    message: {
      root: {
        borderRadius: "0.75rem",
        borderWidth: "1px",
      },
      content: {
        padding: "0.625rem 0.875rem",
        gap: "0.5rem",
      },
      text: {
        fontSize: "0.8125rem",
        fontWeight: "500",
      },
      success: {
        background: "var(--success-bg)",
        borderColor: "var(--success-border)",
        color: "var(--success-colour)",
      },
      info: {
        background: "var(--info-bg)",
        borderColor: "var(--info-border)",
        color: "var(--info-colour)",
      },
      warn: {
        background: "var(--warning-bg)",
        borderColor: "var(--warning-border)",
        color: "var(--warning-colour)",
      },
      error: {
        background: "var(--danger-bg)",
        borderColor: "var(--danger-border)",
        color: "var(--danger-colour)",
      },
      secondary: {
        background: "var(--surface-card)",
        borderColor: "var(--border)",
        color: "var(--text-color)",
      },
    },
    togglebutton: {
      root: {
        padding: "0.2rem",
        borderRadius: "0.75rem",
        background: "var(--input-bg)",
        checkedBackground: "var(--input-bg)",
        hoverBackground: "var(--input-bg)",
        borderColor: "var(--border)",
        checkedBorderColor: "var(--border)",
        color: "var(--muted)",
        hoverColor: "var(--text-color)",
        checkedColor: "var(--on-accent)",
      },
      icon: {
        color: "var(--muted)",
        hoverColor: "var(--text-color)",
        checkedColor: "var(--on-accent)",
      },
      content: {
        padding: "0.375rem 0.75rem",
        borderRadius: "0.55rem",
        checkedBackground: "var(--accent)",
        checkedShadow: "0 2px 8px rgba(0, 0, 0, 0.25)",
      },
    },
    selectbutton: {
      root: {
        borderRadius: "0.75rem",
      },
      css: () => `
        .p-selectbutton {
          background: var(--input-bg);
          border: 1px solid var(--border);
          border-radius: 0.75rem;
          padding: 0.2rem;
          gap: 0.2rem;
        }

        .p-selectbutton .p-togglebutton {
          border: none;
          background: transparent;
          padding: 0;
          flex: 1 1 0%;
        }

        .p-selectbutton .p-togglebutton .p-togglebutton-content {
          width: 100%;
          justify-content: center;
          transition: background-color 150ms ease, color 150ms ease;
        }

        .p-selectbutton .p-togglebutton:not(.p-togglebutton-checked):hover .p-togglebutton-content {
          background: rgba(255, 255, 255, 0.07);
        }
      `,
    },
    progressbar: {
      root: {
        background: "rgba(255, 255, 255, 0.10)",
        borderRadius: "9999px",
        height: "0.5rem",
      },
      value: {
        background: "var(--accent)",
      },
      css: () => `
        .p-progressbar.pb-danger .p-progressbar-value {
          background: var(--danger-colour);
        }
        .p-progressbar.pb-warn .p-progressbar-value {
          background: var(--warning-colour);
        }
        .p-progressbar.pb-success .p-progressbar-value {
          background: var(--success-colour);
        }
      `,
    },
    tag: {
      root: {
        borderRadius: "9999px",
        padding: "0.175rem 0.5rem",
        fontWeight: "600",
      },
      primary: {
        background: "var(--success-bg)",
        color: "var(--accent)",
      },
      secondary: {
        background: "rgba(255, 255, 255, 0.08)",
        color: "var(--text-color)",
      },
      success: {
        background: "var(--success-bg)",
        color: "var(--accent)",
      },
      info: {
        background: "var(--info-bg)",
        color: "var(--info-colour)",
      },
      warn: {
        background: "var(--warning-bg)",
        color: "var(--warning-colour)",
      },
      danger: {
        background: "var(--danger-bg)",
        color: "var(--danger-colour)",
      },
    },
    badge: {
      primary: {
        background: "var(--success-bg)",
        color: "var(--accent)",
      },
      secondary: {
        background: "rgba(255, 255, 255, 0.08)",
        color: "var(--text-color)",
      },
      success: {
        background: "var(--success-bg)",
        color: "var(--accent)",
      },
    },
    accordion: {
      panel: {
        borderColor: "var(--border)",
      },
      header: {
        padding: "0.625rem 0.25rem",
        background: "transparent",
        hoverBackground: "rgba(255, 255, 255, 0.04)",
        activeBackground: "transparent",
        activeHoverBackground: "rgba(255, 255, 255, 0.04)",
        color: "var(--text-color)",
        hoverColor: "#ffffff",
        activeColor: "var(--text-color)",
        activeHoverColor: "#ffffff",
      },
      content: {
        background: "transparent",
        color: "var(--text-color)",
        padding: "0.25rem 0.25rem 0.75rem 0.25rem",
      },
    },
    divider: {
      root: {
        borderColor: "var(--border)",
      },
    },
    toast: {
      root: {
        borderRadius: "0.875rem",
      },
      normal: {
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        detailColor: "var(--muted)",
      },
      secondary: {
        background: "var(--surface-drawer)",
        borderColor: "var(--surface-drawer-border)",
        color: "var(--text-color)",
        detailColor: "var(--muted)",
      },
      success: {
        background: "color-mix(in srgb, var(--surface-drawer) 88%, var(--success))",
        borderColor: "var(--success-border)",
        color: "var(--accent)",
        detailColor: "var(--text-color)",
      },
      info: {
        background: "color-mix(in srgb, var(--surface-drawer) 88%, var(--info))",
        borderColor: "var(--info-border)",
        color: "var(--info-colour)",
        detailColor: "var(--text-color)",
      },
      warn: {
        background: "color-mix(in srgb, var(--surface-drawer) 88%, var(--warning))",
        borderColor: "var(--warning-border)",
        color: "var(--warning-colour)",
        detailColor: "var(--text-color)",
      },
      error: {
        background: "color-mix(in srgb, var(--surface-drawer) 88%, var(--danger))",
        borderColor: "var(--danger-border)",
        color: "var(--danger-colour)",
        detailColor: "var(--text-color)",
      },
    },
  },
});

export const ExpensesTheme = definePreset(Aura, {
  ...DrawerPreset,
  semantic: {
    ...DrawerPreset.semantic,
    typography: {
      fontFamily: "'Meiryo UI', Meiryo, sans-serif",
    },
  },
});

export default DrawerPreset;
