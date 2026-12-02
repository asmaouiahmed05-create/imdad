CREATE TYPE "RequestForQuotationStatus" AS ENUM (
  'DRAFT',
  'SENT',
  'RECEIVED',
  'ACCEPTED',
  'REJECTED'
);

CREATE TABLE "SourcingRequest" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "currencyCode" VARCHAR(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SourcingRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SourcingRequest_currencyCode_check"
    CHECK ("currencyCode" ~ '^[A-Z]{3}$')
);

CREATE TABLE "SourcingRequestLine" (
  "id" TEXT NOT NULL,
  "sourcingRequestId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "productSku" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "requestedQuantity" DOUBLE PRECISION NOT NULL,
  "targetUnitPrice" DECIMAL(18,6),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SourcingRequestLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SourcingRequestLine_requestedQuantity_check"
    CHECK ("requestedQuantity" > 0),
  CONSTRAINT "SourcingRequestLine_targetUnitPrice_check"
    CHECK ("targetUnitPrice" IS NULL OR "targetUnitPrice" >= 0)
);

CREATE TABLE "RequestForQuotation" (
  "id" TEXT NOT NULL,
  "sourcingRequestId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "status" "RequestForQuotationStatus" NOT NULL DEFAULT 'DRAFT',
  "quotedDeliveryAt" TIMESTAMP(3),
  "notes" TEXT,
  "sentAt" TIMESTAMP(3),
  "receivedAt" TIMESTAMP(3),
  "acceptedAt" TIMESTAMP(3),
  "rejectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RequestForQuotation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequestForQuotationLine" (
  "id" TEXT NOT NULL,
  "requestForQuotationId" TEXT NOT NULL,
  "sourcingRequestLineId" TEXT NOT NULL,
  "quotedUnitPrice" DECIMAL(18,6),
  CONSTRAINT "RequestForQuotationLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestForQuotationLine_quotedUnitPrice_check"
    CHECK ("quotedUnitPrice" IS NULL OR "quotedUnitPrice" >= 0)
);

ALTER TABLE "PurchaseOrder"
  ADD COLUMN "requestForQuotationId" TEXT;

CREATE UNIQUE INDEX "SourcingRequestLine_sourcingRequestId_productId_key"
  ON "SourcingRequestLine"("sourcingRequestId", "productId");
CREATE INDEX "SourcingRequest_createdAt_idx"
  ON "SourcingRequest"("createdAt");
CREATE INDEX "SourcingRequestLine_productId_idx"
  ON "SourcingRequestLine"("productId");
CREATE UNIQUE INDEX "RequestForQuotation_sourcingRequestId_supplierId_key"
  ON "RequestForQuotation"("sourcingRequestId", "supplierId");
CREATE INDEX "RequestForQuotation_supplierId_createdAt_idx"
  ON "RequestForQuotation"("supplierId", "createdAt");
CREATE INDEX "RequestForQuotation_status_updatedAt_idx"
  ON "RequestForQuotation"("status", "updatedAt");
CREATE UNIQUE INDEX "RequestForQuotationLine_requestForQuotationId_sourcingRequestLineId_key"
  ON "RequestForQuotationLine"("requestForQuotationId", "sourcingRequestLineId");
CREATE INDEX "RequestForQuotationLine_sourcingRequestLineId_idx"
  ON "RequestForQuotationLine"("sourcingRequestLineId");
CREATE UNIQUE INDEX "PurchaseOrder_requestForQuotationId_key"
  ON "PurchaseOrder"("requestForQuotationId");

ALTER TABLE "SourcingRequestLine"
  ADD CONSTRAINT "SourcingRequestLine_sourcingRequestId_fkey"
  FOREIGN KEY ("sourcingRequestId") REFERENCES "SourcingRequest"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SourcingRequestLine"
  ADD CONSTRAINT "SourcingRequestLine_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequestForQuotation"
  ADD CONSTRAINT "RequestForQuotation_sourcingRequestId_fkey"
  FOREIGN KEY ("sourcingRequestId") REFERENCES "SourcingRequest"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequestForQuotation"
  ADD CONSTRAINT "RequestForQuotation_supplierId_fkey"
  FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequestForQuotationLine"
  ADD CONSTRAINT "RequestForQuotationLine_requestForQuotationId_fkey"
  FOREIGN KEY ("requestForQuotationId") REFERENCES "RequestForQuotation"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RequestForQuotationLine"
  ADD CONSTRAINT "RequestForQuotationLine_sourcingRequestLineId_fkey"
  FOREIGN KEY ("sourcingRequestLineId") REFERENCES "SourcingRequestLine"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrder"
  ADD CONSTRAINT "PurchaseOrder_requestForQuotationId_fkey"
  FOREIGN KEY ("requestForQuotationId") REFERENCES "RequestForQuotation"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
