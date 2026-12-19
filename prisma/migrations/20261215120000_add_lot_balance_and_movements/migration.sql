-- AlterTable
ALTER TABLE `ChemicalShipment` ADD COLUMN `lotId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Lot` ADD COLUMN `reservedQuantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    ADD COLUMN `shippedQuantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    ADD COLUMN `unit` VARCHAR(20) NOT NULL DEFAULT 'kg';

-- CreateTable
CREATE TABLE `LotMovement` (
    `id` VARCHAR(191) NOT NULL,
    `lotId` VARCHAR(191) NOT NULL,
    `type` ENUM('RECEIVED', 'STATUS_CHANGED', 'RESERVED', 'RETURNED', 'SHIPPED') NOT NULL,
    `quantity` DECIMAL(14, 3) NULL,
    `statusBefore` ENUM('RECEIVED', 'UNDER_INSPECTION', 'AVAILABLE', 'RESERVED', 'IN_STORAGE', 'QUARANTINED', 'RELEASED', 'EXPIRED', 'DISPOSED') NULL,
    `statusAfter` ENUM('RECEIVED', 'UNDER_INSPECTION', 'AVAILABLE', 'RESERVED', 'IN_STORAGE', 'QUARANTINED', 'RELEASED', 'EXPIRED', 'DISPOSED') NOT NULL,
    `availableAfter` DECIMAL(14, 3) NOT NULL,
    `shipmentId` VARCHAR(191) NULL,
    `shipmentCode` VARCHAR(60) NULL,
    `actorId` VARCHAR(191) NULL,
    `actorName` VARCHAR(120) NULL,
    `description` VARCHAR(300) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LotMovement_lotId_createdAt_idx`(`lotId`, `createdAt`),
    INDEX `LotMovement_shipmentId_idx`(`shipmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ChemicalShipment_lotId_idx` ON `ChemicalShipment`(`lotId`);

-- AddForeignKey
ALTER TABLE `ChemicalShipment` ADD CONSTRAINT `ChemicalShipment_lotId_fkey` FOREIGN KEY (`lotId`) REFERENCES `Lot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LotMovement` ADD CONSTRAINT `LotMovement_lotId_fkey` FOREIGN KEY (`lotId`) REFERENCES `Lot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lotes que já tinham saído por inteiro (RELEASED) antes do controle de saldo:
-- toda a quantidade recebida conta como expedida.
UPDATE `Lot` SET `shippedQuantity` = `quantity` WHERE `status` = 'RELEASED';

-- Ponto de partida do histórico para os lotes que já existiam: o recebimento.
INSERT INTO `LotMovement` (`id`, `lotId`, `type`, `quantity`, `statusBefore`, `statusAfter`, `availableAfter`, `description`, `createdAt`)
SELECT UUID(), `id`, 'RECEIVED', `quantity`, NULL, 'RECEIVED', `quantity`, 'Lote recebido (registro anterior ao histórico de movimentações).', `createdAt`
FROM `Lot`;
