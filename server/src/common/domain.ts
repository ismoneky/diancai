// 单机体验、旧云函数和自建服务使用同一套业务规则。只在这里转换 CommonJS 接口。
export type Document = Record<string, any>
export type Command = Document & { op: string }
export type RunCommand = (uid: string, command: Command, workspace?: boolean) => Promise<Document>
export interface Documents {
  changes: Map<string, Document>
  removed: string[]
  config: Document
  get(key: string): Promise<Document | null>
  save(row: Document): void
  summaries(): Iterable<Document>
}
export type Transaction = <T>(work: (db: Documents) => Promise<T>) => Promise<T>

interface Storage {
  transaction: Transaction
  storeImage(key: string, input: Buffer): Promise<string>
  deleteImage(file: string): Promise<void>
  present(command: Command, result: Document, uid: string): Document
}
const model = require('../../../shared/domain/model')
export const check: (condition: unknown, message?: string) => asserts condition = model.check
export const validId: (value: unknown, prefix: string) => boolean = model.validId
export const canReadMemories: (k: Document, meal: Document, uid: string) => boolean = model.canReadMemories
export const id: (prefix: string) => string = model.id
export const text: (value: unknown, limit: number, label?: string) => string = model.text
export const recipe: (input: Document, previous?: Document) => Document = model.recipe
export const uniqueName: (rows: Document[], name: string, current?: string) => void = model.uniqueName
export const uploaded: symbol = model.uploaded
export const { starter, categories }: {
  starter: () => Document[]
  categories: Record<string, string>
} = require('../../../shared/domain/starter')
export const { documents, createService }: {
  documents: (read: (id: string) => Document | null, seed?: ((db: Documents, user: Document) => void) | null) => Documents
  createService: (storage: Storage) => RunCommand
} = require('../../../shared/domain/service')
