import { prisma } from "./prisma";
import { MAX_MEMBERS_PER_PET } from "./constants";
import type { Pet, User } from "@prisma/client";

export interface PetContext {
  pet: Pet;
  members: { id: string; userId: string; joinedAt: Date; lastSeenAt: Date; user: User }[];
  partner: { id: string; userId: string; joinedAt: Date; lastSeenAt: Date; user: User } | null;
  isOwner: boolean;
}

/**
 * Ambil konteks pet untuk user yang sedang terautentikasi (single player).
 */
export async function getPetContextForUser(
  userId: string,
  petId?: string
): Promise<PetContext | null> {
  const membership = await prisma.petMember.findFirst({
    where: { userId },
    include: {
      pet: true,
      user: true,
    },
  });

  // Tanpa pet -> pengguna belum punya kucing.
  if (!membership) return null;
  const pet = membership.pet;

  if (petId && petId !== pet.id) {
    // User hanya boleh akses pet yang mereka ajak.
    return null;
  }

  const members = await prisma.petMember.findMany({
    where: { petId: pet.id },
    include: { user: true },
    orderBy: { joinedAt: "asc" },
  });

  if (members.length < 2) {
    // Belum genap 2 member (misal owner baru), cukup kembalikan membership sendiri.
  }

  const partner = members.find((m) => m.userId !== userId) ?? null;

  return {
    pet,
    members,
    partner,
    isOwner: members[0]?.userId === userId,
  };
}

/**
 * Buat invite code 6 karakter unik.
 */
export async function generateInviteCode(): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  let exists = false;
  let attempts = 0;
  do {
    code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    const existing = await prisma.pet.findUnique({ where: { inviteCode: code } });
    exists = !!existing;
    attempts++;
  } while (exists && attempts < 20);
  if (exists) throw new Error("Gagal membuat invite code, coba lagi.");
  return code;
}

export { MAX_MEMBERS_PER_PET };
