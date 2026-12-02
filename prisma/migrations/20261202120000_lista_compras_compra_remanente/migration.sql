-- Sobrante del mes anterior: una "compra" sin precio que no suma a lo gastado.
ALTER TABLE "ListaCompraCompra" ADD COLUMN "remanente" BOOLEAN NOT NULL DEFAULT false;
