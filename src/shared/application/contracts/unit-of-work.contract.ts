/**
 * Unidade de trabalho: tudo o que os repositórios gravarem dentro de `run`
 * vale junto ou não vale. É usada quando um caso de uso altera mais de um
 * agregado e um não pode ficar gravado sem o outro, como a carga e o saldo do
 * lote de onde ela sai.
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}

/** Token de injeção usado pelo Nest para resolver a implementação concreta. */
export const UNIT_OF_WORK = Symbol('UnitOfWork');
