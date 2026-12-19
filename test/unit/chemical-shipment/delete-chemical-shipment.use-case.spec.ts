import { DeleteChemicalShipmentUseCase } from '@/modules/chemical-shipment/application/use-cases/chemical-shipment/delete-chemical-shipment.use-case.js';
import { ChemicalShipment } from '@/modules/chemical-shipment/domain/entities/chemical-shipment/chemical-shipment.entity.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';
import { ChemicalShipmentMock } from '../../mocks/chemical-shipment.mock.js';
import { LotAllocationService } from '@/modules/chemical-products/application/services/lot-allocation.service.js';
import { LotRepositoryMock } from '../../mocks/lot-repository.mock.js';
import { UnitOfWorkMock } from '../../mocks/unit-of-work.mock.js';

describe('DeleteChemicalShipmentUseCase', () => {
  let chemicalShipments: ChemicalShipmentMock;
  let useCase: DeleteChemicalShipmentUseCase;

  beforeEach(() => {
    chemicalShipments = new ChemicalShipmentMock();
    useCase = new DeleteChemicalShipmentUseCase(
      chemicalShipments,
      new LotAllocationService(new LotRepositoryMock()),
      new UnitOfWorkMock(),
    );
  });

  it('deve lançar ResourceNotFoundError quando a carga química não for encontrada', async () => {
    await expect(useCase.execute('id-inexistente')).rejects.toThrow(
      ResourceNotFoundError,
    );
  });

  it('deve remover a carga química quando encontrada', async () => {
    const shipment = await chemicalShipments.create(
      ChemicalShipment.create({
        productId: 'prod-001',
        responsibleUserId: 'user-001',
        documentsIds: 'doc-001',
        quantityProduct: 100,
      }),
    );

    await useCase.execute(shipment.id);

    await expect(chemicalShipments.findById(shipment.id)).resolves.toBeNull();
  });
});
