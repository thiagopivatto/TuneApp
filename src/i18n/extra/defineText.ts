/** Textos de uma area do app: ingles e a base e pt/es precisam ter exatamente as mesmas chaves. */
export interface ExtraText<T extends Record<string, string>> {
  en: T;
  pt: Record<keyof T, string>;
  es: Record<keyof T, string>;
}

export function defineText<T extends Record<string, string>>(text: ExtraText<T>): ExtraText<T> {
  return text;
}
