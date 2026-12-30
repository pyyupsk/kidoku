export type Detail = { message: string; property?: string };

// The answer of LINE to a wrong request.
export type Refusal = { message: string; details?: Detail[] };

export const printDetail = ({ property, message }: Detail) =>
  [property, message].filter(Boolean).join(': ');
