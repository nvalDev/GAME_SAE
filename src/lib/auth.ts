import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const email = ((credentials?.email ?? "") as string).trim().toLowerCase();
        const password = (credentials?.password ?? "") as string;
        if (!email || !password) return null;
        // Game ini khusus untuk SAE — akun lain tidak bisa masuk.
        if (email !== "sae@gmail.com") return null;
        let user;
        try {
          user = await prisma.user.findUnique({
            where: { email },
          });
          // Akun lama mungkin tersimpan dengan kapital berbeda: coba case-insensitive.
          if (!user) {
            user = await prisma.user.findFirst({
              where: { email: { equals: email, mode: "insensitive" } },
            });
          }
        } catch (e) {
          // Error DB/server JANGAN disamarkan jadi "password salah":
          // lempar agar client menerima CallbackRouteError dan bisa
          // menampilkan pesan server yang akurat.
          console.error("[auth] Gagal query user (DB belum terhubung/tabel belum ada?):", e);
          throw e;
        }
        if (!user?.passwordHash) return null;
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name ?? user.email.split("@")[0],
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 hari
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
  },
});
