import FamilyUpdatesAdmin from "./FamilyUpdatesAdmin";

export default async function FamilyUpdatesPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialMissingJerseyOnly = params.filter === "missing_jersey";
  return <FamilyUpdatesAdmin initialMissingJerseyOnly={initialMissingJerseyOnly} />;
}
