-- CreateTable
CREATE TABLE "public"."InquiryAssignment" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "assignedUserId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InquiryAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InquiryAssignment_inquiryId_assignedAt_idx" ON "public"."InquiryAssignment"("inquiryId", "assignedAt");

-- CreateIndex
CREATE INDEX "InquiryAssignment_assignedUserId_idx" ON "public"."InquiryAssignment"("assignedUserId");

-- CreateIndex
CREATE INDEX "InquiryAssignment_assignedById_idx" ON "public"."InquiryAssignment"("assignedById");

-- AddForeignKey
ALTER TABLE "public"."InquiryAssignment" ADD CONSTRAINT "InquiryAssignment_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "public"."Inquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InquiryAssignment" ADD CONSTRAINT "InquiryAssignment_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InquiryAssignment" ADD CONSTRAINT "InquiryAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
