import { ApproveLotUseCase } from '@/modules/chemical-products/application/use-cases/lots/approve-lot.use-case.js';
import { CreateLotUseCase } from '@/modules/chemical-products/application/use-cases/lots/create-lot.use-case.js';
import { ListLotMovementsUseCase } from '@/modules/chemical-products/application/use-cases/lots/list-lot-movements.use-case.js';
import { QuarantineLotUseCase } from '@/modules/chemical-products/application/use-cases/lots/quarantine-lot.use-case.js';
import { ReserveLotUseCase } from '@/modules/chemical-products/application/use-cases/lots/reserve-lot.use-case.js';
import { StartLotInspectionUseCase } from '@/modules/chemical-products/application/use-cases/lots/start-lot-inspection.use-case.js';
import { UpdateLotUseCase } from '@/modules/chemical-products/application/use-cases/lots/update-lot.use-case.js';
import { ChemicalProduct } from '@/modules/chemical-products/domain/entities/chemical-product.entity.js';
import { LotMovementType } from '@/modules/chemical-products/domain/enums/lot-movement-type.enum.js';
import { LotStatus } from '@/modules/chemical-products/domain/enums/lot-status.enum.js';
import { ProductPhysicalState } from '@/modules/chemical-products/domain/enums/product-physical-state.enum.js';
import { ProductRiskClass } from '@/modules/chemical-products/domain/enums/product-risk-class.enum.js';
import { ProductStatus } from '@/modules/chemical-products/domain/enums/product-status.enum.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { ChemicalProductRepositoryMock } from '../../../mocks/chemical-product-repository.mock.js';
import { LotRepositoryMock } from '../../../mocks/lot-repository.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('Histórico dos lotes', () => {
  let products: ChemicalProductRepositoryMock;
  let lots: LotRepositoryMock;
  let users: UserRepositoryMock;
  let product: ChemicalProduct;
  let operator: User;

  beforeEach(async () => {
    products = new ChemicalProductRepositoryMock();
    lots = new LotRepositoryMock();
    users = new UserRepositoryMock();
    operator = await users.create(
      User.create({
        name: 'Maria Operadora',
        email: 'maria@quimovia.com',
        passwordHash: 'hash',
        role: UserRole.PORT_OPERATOR,
      }),
    );
    product = await products.create(
      ChemicalProduct.create({
        code: 'H2SO4-98',
        technicalName: 'Ácido sulfúrico',
        unNumber: '1830',
        riskClass: ProductRiskClass.CORROSIVE_SUBSTANCES,
        physicalState: ProductPhysicalState.LIQUID,
        responsibleUserId: operator.id,
        status: ProductStatus.ACTIVE,
      }),
    );
  });

  it('o recebimento é o primeiro registro, com a quantidade, a unidade e quem registrou', async () => {
    const lot = await new CreateLotUseCase(products, lots, users).execute(
      product.id,
      { lotNumber: 'L1', quantity: 250, unit: 't' },
      { id: operator.id },
    );

    expect(lot.unit).toBe('t');
    expect(lots.movements).toHaveLength(1);
    expect(lots.movements[0]).toMatchObject({
      lotId: lot.id,
      type: LotMovementType.RECEIVED,
      quantity: 250,
      statusBefore: null,
      statusAfter: LotStatus.RECEIVED,
      availableAfter: 250,
      shipmentId: null,
      actorId: operator.id,
      actorName: 'Maria Operadora',
      description: 'Lote recebido com 250 t.',
    });
  });

  it('cada mudança de status registra de qual para qual, e quem fez', async () => {
    const lot = await new CreateLotUseCase(products, lots, users).execute(
      product.id,
      {
        lotNumber: 'L1',
        quantity: 100,
      },
    );

    await new StartLotInspectionUseCase(lots, users).execute(
      product.id,
      lot.id,
      {
        id: operator.id,
      },
    );
    await new ApproveLotUseCase(lots, users).execute(product.id, lot.id, {
      id: operator.id,
    });
    await new ReserveLotUseCase(lots, users).execute(product.id, lot.id, {
      operationId: 'OP-7',
    });
    await new QuarantineLotUseCase(lots, users).execute(product.id, lot.id);

    expect(
      lots.movements.map((movement) => [
        movement.type,
        movement.statusBefore,
        movement.statusAfter,
      ]),
    ).toEqual([
      [LotMovementType.RECEIVED, null, LotStatus.RECEIVED],
      [
        LotMovementType.STATUS_CHANGED,
        LotStatus.RECEIVED,
        LotStatus.UNDER_INSPECTION,
      ],
      [
        LotMovementType.STATUS_CHANGED,
        LotStatus.UNDER_INSPECTION,
        LotStatus.AVAILABLE,
      ],
      [LotMovementType.STATUS_CHANGED, LotStatus.AVAILABLE, LotStatus.RESERVED],
      [
        LotMovementType.STATUS_CHANGED,
        LotStatus.RESERVED,
        LotStatus.QUARANTINED,
      ],
    ]);
    expect(lots.movements[1]).toMatchObject({
      actorName: 'Maria Operadora',
      quantity: null,
      description: 'Inspeção do lote iniciada.',
    });
    expect(lots.movements[3].description).toBe(
      'Lote reservado para a operação "OP-7".',
    );
    expect(lots.movements[4].actorId).toBeNull();
  });

  it('uma transição recusada não deixa registro', async () => {
    const lot = await new CreateLotUseCase(products, lots, users).execute(
      product.id,
      {
        lotNumber: 'L1',
        quantity: 100,
      },
    );

    await expect(
      new ApproveLotUseCase(lots, users).execute(product.id, lot.id),
    ).rejects.toThrow(BusinessRuleError);

    expect(lots.movements).toHaveLength(1);
  });

  it('a unidade pode ser corrigida durante a conferência', async () => {
    const lot = await new CreateLotUseCase(products, lots, users).execute(
      product.id,
      {
        lotNumber: 'L1',
        quantity: 100,
      },
    );

    const updated = await new UpdateLotUseCase(lots).execute(
      product.id,
      lot.id,
      { unit: 'L' },
    );

    expect(updated.unit).toBe('L');
  });

  describe('consulta', () => {
    it('lista do registro mais recente ao mais antigo, com paginação', async () => {
      const lot = await new CreateLotUseCase(products, lots, users).execute(
        product.id,
        {
          lotNumber: 'L1',
          quantity: 100,
        },
      );
      await new StartLotInspectionUseCase(lots, users).execute(
        product.id,
        lot.id,
      );
      await new ApproveLotUseCase(lots, users).execute(product.id, lot.id);

      const useCase = new ListLotMovementsUseCase(lots);
      const all = await useCase.execute(product.id, lot.id);

      expect(all.total).toBe(3);
      expect(all.page).toBe(1);
      expect(all.pageSize).toBe(20);
      expect(all.items.map((movement) => movement.statusAfter)).toEqual([
        LotStatus.AVAILABLE,
        LotStatus.UNDER_INSPECTION,
        LotStatus.RECEIVED,
      ]);

      const secondPage = await useCase.execute(product.id, lot.id, {
        page: 2,
        pageSize: 2,
      });

      expect(secondPage.total).toBe(3);
      expect(secondPage.items).toHaveLength(1);
      expect(secondPage.items[0].type).toBe(LotMovementType.RECEIVED);
    });

    it('lança erro para lote inexistente ou de outro produto', async () => {
      const lot = await new CreateLotUseCase(products, lots, users).execute(
        product.id,
        {
          lotNumber: 'L1',
          quantity: 100,
        },
      );
      const useCase = new ListLotMovementsUseCase(lots);

      await expect(useCase.execute(product.id, 'nope')).rejects.toThrow(
        ResourceNotFoundError,
      );
      await expect(useCase.execute('outro-produto', lot.id)).rejects.toThrow(
        ResourceNotFoundError,
      );
    });
  });

  it('mudar o status é recusado se uma carga mexeu no lote ao mesmo tempo', async () => {
  const lot = await new CreateLotUseCase(products, lots, users).execute(
    product.id,
    { lotNumber: 'L1', quantity: 100 },
  );
  lots.conflictsToSimulate = 1;

  await expect(
    new QuarantineLotUseCase(lots, users).execute(product.id, lot.id),
  ).rejects.toBeInstanceOf(ConflictError);
  expect(lots.movements).toHaveLength(1);
});

});
