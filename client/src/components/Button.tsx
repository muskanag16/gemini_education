import type { ButtonHTMLAttributes } from "react";

const styles = {
  primary: "bg-sage text-white hover:bg-sage-dark",
  secondary: "border border-line bg-white text-ink hover:bg-linen",
  quiet: "text-blue underline-offset-4 hover:underline",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof styles;
}

export function Button({ variant = "primary", className = "", type = "button", ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
