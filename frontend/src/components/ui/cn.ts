/**
 * Simple class name merge utility (replaces clsx for minimal deps)
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}
