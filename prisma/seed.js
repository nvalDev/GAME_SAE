const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("couple123", 10);

  const daniel = await prisma.user.upsert({
    where: { email: "daniel@gmail.com" },
    update: { passwordHash, name: "Daniel" },
    create: { email: "daniel@gmail.com", name: "Daniel", passwordHash },
  });

  const sae = await prisma.user.upsert({
    where: { email: "sae@gmail.com" },
    update: { passwordHash, name: "SAE" },
    create: { email: "sae@gmail.com", name: "SAE", passwordHash },
  });

  const pet = await prisma.pet.upsert({
    where: { inviteCode: "COUPL1" },
    update: {},
    create: {
      name: "Milo",
      furColor: "orange",
      adoptedAt: new Date(Date.now() - 500 * 24 * 60 * 60 * 1000),
      anniversaryStartDate: new Date(Date.now() - 500 * 24 * 60 * 60 * 1000),
      inviteCode: "COUPL1",
      members: {
        create: [{ userId: daniel.id }, { userId: sae.id }],
      },
    },
  });

  console.log(`Seed selesai. Pet: ${pet.id}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
