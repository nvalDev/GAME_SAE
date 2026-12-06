import Dashboard from "@/components/dashboard/Dashboard";

export default async function PetPage({
  params,
}: {
  params: Promise<{ petId: string }>;
}) {
  const { petId } = await params;
  return <Dashboard petId={petId} />;
}
