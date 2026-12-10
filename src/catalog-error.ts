export enum ErrorCode {
  Unauthenticated = 'unauthenticated', NotFound = 'not_found', Conflict = 'conflict',
  InvalidTransition = 'invalid_transition', Validation = 'validation_error',
}
export class CatalogError extends Error {
  constructor(public readonly code: ErrorCode, message: string) { super(message); }
}
