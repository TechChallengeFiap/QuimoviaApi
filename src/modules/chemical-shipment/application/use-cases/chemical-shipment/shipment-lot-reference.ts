import type { ShipmentLotReference } from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import type { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';

/** O que o lote precisa saber da carga para reservar, devolver ou expedir a quantidade dela. */
export function shipmentLotReference(
  shipment: ChemicalShipment,
): ShipmentLotReference {
  return {
    id: shipment.id,
    code: shipment.code,
    productId: shipment.productId,
    unit: shipment.unit,
  };
}
