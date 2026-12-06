-- CreateTable
CREATE TABLE "IntentContext" (
    "id" TEXT NOT NULL,
    "bindingHash" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "intent" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntentContext_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntentContext_expiresAt_idx" ON "IntentContext"("expiresAt");

-- CreateIndex
CREATE INDEX "IntentContext_bindingHash_idx" ON "IntentContext"("bindingHash");
