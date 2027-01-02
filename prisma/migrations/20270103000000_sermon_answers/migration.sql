-- CreateTable
CREATE TABLE "SermonAnswer" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "segments" JSONB NOT NULL,
    "sources" JSONB NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SermonAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SermonAnswerUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SermonAnswerUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SermonAnswer_key_key" ON "SermonAnswer"("key");

-- CreateIndex
CREATE INDEX "SermonAnswer_createdAt_idx" ON "SermonAnswer"("createdAt");

-- CreateIndex
CREATE INDEX "SermonAnswerUse_userId_createdAt_idx" ON "SermonAnswerUse"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SermonAnswerUse_createdAt_idx" ON "SermonAnswerUse"("createdAt");

-- AddForeignKey
ALTER TABLE "SermonAnswerUse" ADD CONSTRAINT "SermonAnswerUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

