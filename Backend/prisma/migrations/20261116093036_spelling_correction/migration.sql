/*
  Warnings:

  - You are about to drop the column `rejectionReson` on the `Claim` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Claim" DROP COLUMN "rejectionReson",
ADD COLUMN     "rejectionReason" TEXT;
