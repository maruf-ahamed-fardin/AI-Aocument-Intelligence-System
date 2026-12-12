import { Suspense } from "react";
import { DocumentView } from "@/components/document/DocumentView";
import { Loading } from "@/components/ui";

async function DocumentRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentView id={id} />;
}

export default function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  return (
    <Suspense fallback={<Loading label="Loading document…" />}>
      <DocumentRoute params={params} />
    </Suspense>
  );
}
