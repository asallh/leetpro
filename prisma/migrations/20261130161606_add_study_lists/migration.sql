-- AlterTable
ALTER TABLE "user" ADD COLUMN     "preferred_list_id" TEXT;

-- CreateTable
CREATE TABLE "study_list" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "problem_ids" INTEGER[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_list_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "study_list" ADD CONSTRAINT "study_list_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
