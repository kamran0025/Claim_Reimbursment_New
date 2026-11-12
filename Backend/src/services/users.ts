import { Role } from "../../generated/prisma/enums.ts";
import { prisma } from "../lib/prisma.ts";
import { serializeUser } from "./serializers.ts";

export const listActiveApprovers = async () => {
    const approvers = await prisma.user.findMany({
        where: {role: Role.APPROVER, isActive: true},
        orderBy: {name: 'asc'},
    })
    return approvers.map(serializeUser);
}

export const listEmployees = async () => {
    const employees = await prisma.user.findMany({
        where: {role: {in: [Role.APPROVER, Role.CLAIMANT]}},
        orderBy: {name: 'asc'},
    })
    return employees.map(serializeUser);
}