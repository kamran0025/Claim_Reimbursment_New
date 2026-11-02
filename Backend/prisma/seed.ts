import { PrismaClient } from "../generated/client";
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'password123';

const seedUsers = [
    { id: 'u_finance1', name: 'Neha Kulkarni', email: 'finance@example.com', role: Role.FINANCE },
    { id: 'u_approver1', name: 'Arjun Mehta', email: 'approver1@example.com', role: Role.APPROVER },
    { id: 'u_approver2', name: 'Kavita Rao', email: 'approver2@example.com', role: Role.APPROVER },
    { id: 'u_approver3', name: 'Sanjay Iyer', email: 'approver3@example.com', role: Role.APPROVER },
    { id: 'u_employee1', name: 'Rahul Sharma', email: 'employee1@example.com', role: Role.CLAIMANT },
    { id: 'u_employee2', name: 'Ananya Gupta', email: 'employee2@example.com', role: Role.CLAIMANT },
    { id: 'u_employee3', name: 'Vikram Singh', email: 'employee3@example.com', role: Role.CLAIMANT },
];