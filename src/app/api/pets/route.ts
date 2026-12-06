import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { generateInviteCode } from "@/lib/couple";

export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { name, furColor, anniversaryStartDate } = await req.json();
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json(
        { error: "Nama kucing wajib diisi (min. 2 karakter)." },
        { status: 400 }
      );
    }

    const startDate = anniversaryStartDate
      ? new Date(anniversaryStartDate)
      : new Date();

    const pet = await prisma.pet.create({
      data: {
        name: name.trim(),
        furColor: furColor || "orange",
        adoptedAt: startDate,
        anniversaryStartDate: anniversaryStartDate ? startDate : null,
        inviteCode: await generateInviteCode(),
        members: {
          create: {
            userId,
          },
        },
      },
    });

    return NextResponse.json({ petId: pet.id, inviteCode: pet.inviteCode, pet });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal membuat kucing." },
      { status: 500 }
    );
  }
}
