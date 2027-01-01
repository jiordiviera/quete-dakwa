import type { ComponentProps } from "react";

const styles = {
  principal: "bg-taxi text-asphalte shadow-[0_5px_0_var(--color-terre)]",
  secondaire: "border-2 border-current",
};

export default function Bouton({ variante = "principal", className = "", ...props }: ComponentProps<"button"> & { variante?: keyof typeof styles }) {
  return (
    <button
      type="button"
      data-variante={variante}
      className={`inline-flex min-h-tap cursor-pointer items-center justify-center gap-3 rounded-carte px-6 font-bold active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${styles[variante]} ${className}`}
      {...props}
    />
  );
}
