"use client";
import { createContext } from "react";

/**
 * A lightweight context that carries the current environment string ("PROD" | "STAGE" | "DEV").
 * Used by useApi to automatically inject the X-Environment header.
 * Kept separate from the full ShellContext to avoid circular imports
 * (useApi lives in lib/, ShellContext lives in components/).
 */
export const ShellEnvContext = createContext<string | null>(null);
