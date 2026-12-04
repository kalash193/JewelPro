export const queryKeys = {
  session: ['auth', 'session'] as const,
  team: ['auth', 'team'] as const,
  health: ['system', 'health'] as const,
  products: (filters?: { q?: string; category?: string; page?: number }) => ['products', filters ?? {}] as const,
  product: (id: string) => ['products', id] as const,
  customers: ['customers'] as const,
  suppliers: ['suppliers'] as const,
  inventory: ['inventory'] as const,
  sales: ['sales'] as const,
  purchases: ['purchases'] as const,
  dashboard: ['dashboard'] as const,
}
