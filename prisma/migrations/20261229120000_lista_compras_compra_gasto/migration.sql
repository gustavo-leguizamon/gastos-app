-- Gasto con el que se pagó una compra de la lista (vínculo opcional; borrar el gasto la deja sin asociar).
ALTER TABLE "ListaCompraCompra" ADD COLUMN "gastoId" INTEGER;

CREATE INDEX "ListaCompraCompra_gastoId_idx" ON "ListaCompraCompra"("gastoId");

ALTER TABLE "ListaCompraCompra" ADD CONSTRAINT "ListaCompraCompra_gastoId_fkey" FOREIGN KEY ("gastoId") REFERENCES "Gasto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
