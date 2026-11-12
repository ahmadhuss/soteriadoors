-- Odoo product chosen for each door category (managed on the Integrations page).
CREATE TABLE "OdooProductMapping" (
    "category" "DoorCategory" NOT NULL,
    "odooProductId" INTEGER NOT NULL,
    "odooProductName" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OdooProductMapping_pkey" PRIMARY KEY ("category")
);
