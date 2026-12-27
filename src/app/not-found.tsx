import Link from "next/link";
import { buttonClass, Card } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-16">
      <Card>
        <div className="space-y-4 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-ink-100 text-ink-600">
            <Icon name="search" size={22} />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">404</p>
            <h1 className="font-display text-xl font-bold text-ink-900">Page not found</h1>
            <p className="text-sm text-ink-500">
              The page or document you are looking for does not exist or has been moved.
            </p>
          </div>
          <div className="pt-2">
            <Link href="/" className={buttonClass("primary")}>
              <Icon name="arrowLeft" size={16} />
              Back to documents
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
