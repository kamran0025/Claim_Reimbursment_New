/*
  Warnings:

  - You are about to drop the column `rejectedAt` on the `Claim` table. All the data in the column will be lost.
  - You are about to drop the column `rejectedById` on the `Claim` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Claim" DROP CONSTRAINT "Claim_rejectedById_fkey";

-- AlterTable
ALTER TABLE "Claim" DROP COLUMN "rejectedAt",
DROP COLUMN "rejectedById";
