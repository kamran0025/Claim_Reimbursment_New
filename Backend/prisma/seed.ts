import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "../generated/prisma/client.js";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

const prisma = new PrismaClient({ adapter });

const DEMO_PASSWORD = "password123";

const seedUsers = [
  {
    id: "u_finance1",
    name: "Neha Kulkarni",
    email: "finance@example.com",
    role: Role.FINANCE,
  },
  {
    id: "u_approver1",
    name: "Arjun Mehta",
    email: "approver1@example.com",
    role: Role.APPROVER,
  },
  {
    id: "u_approver2",
    name: "Kavita Rao",
    email: "approver2@example.com",
    role: Role.APPROVER,
  },
  {
    id: "u_approver3",
    name: "Sanjay Iyer",
    email: "approver3@example.com",
    role: Role.APPROVER,
  },
  {
    id: "u_employee1",
    name: "Rahul Sharma",
    email: "employee1@example.com",
    role: Role.CLAIMANT,
  },
  {
    id: "u_employee2",
    name: "Ananya Gupta",
    email: "employee2@example.com",
    role: Role.CLAIMANT,
  },
  {
    id: "u_employee3",
    name: "Vikram Singh",
    email: "employee3@example.com",
    role: Role.CLAIMANT,
  },
];

const createUser = async () => {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const user of seedUsers) {
    await prisma.user.upsert({
      where: { id: user.id },
      create: { ...user, passwordHash, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      update: { ...user, passwordHash, role: user.role, isActive: true,},
    });
  }
};

async function seed() {
  // Seed your database here
  await createUser();
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
