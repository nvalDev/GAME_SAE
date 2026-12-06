import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AuthScreen from "@/components/auth/AuthScreen";
import PetSetup from "@/components/pets/PetSetup";
import Dashboard from "@/components/dashboard/Dashboard";

export default async function Home() {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return <AuthScreen />;
  }

  const membership = await prisma.petMember.findFirst({
    where: { userId },
    include: { pet: true, user: true },
  });

  if (!membership) {
    return <PetSetup />;
  }

  return <Dashboard petId={membership.pet.id} />;
}
