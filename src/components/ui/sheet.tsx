"use client";

import type { ComponentProps } from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";

// Adapted from shadcn/ui's New York Sheet for the full-height editor.
export const Sheet = SheetPrimitive.Root;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

export function SheetContent(props: ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay data-slot="sheet-overlay" className="fixed inset-0 z-40 bg-midnight/50" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className="drawer fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col bg-surface shadow-xl md:w-[480px]"
        {...props}
      />
    </SheetPrimitive.Portal>
  );
}
