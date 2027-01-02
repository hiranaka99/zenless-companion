export type IFormulaData<T> = {
  sheet: string
  name: string
  tag: T // tag used to access value
}

export type IBaseConditionalData =
  | IBaseBoolConditionalData
  | IBaseListConditionalData
  | IBaseNumConditionalData
export type IConditionalData =
  | IBoolConditionalData
  | IListConditionalData
  | INumConditionalData

export type IBoolConditionalData = IBaseBoolConditionalData &
  IConditionalIdentifier
export type IListConditionalData = IBaseListConditionalData &
  IConditionalIdentifier
export type INumConditionalData = IBaseNumConditionalData &
  IConditionalIdentifier

export interface IConditionalIdentifier {
  sheet: string
  name: string
}
/// Conditional whose values are True (1.0) and False (0.0)
export interface IBaseBoolConditionalData {
  type: 'bool'
}
/// Conditional whose values are those in the list. When inputting the
/// entry, use the (0-based) position in the list
export interface IBaseListConditionalData {
  type: 'list'

  list: readonly string[] // feasible values
}
export interface IBaseNumConditionalData {
  type: 'num'

  int_only: boolean // whether the value must be an integer
  min?: number // smallest feasible value, if applicable
  max?: number // largest feasible value, if applicable
}
